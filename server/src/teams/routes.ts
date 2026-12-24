import { Router } from "express";
import { z } from "zod";
import type { Team, TeamMember, User } from "@prisma/client";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, HttpError, type AuthedRequest } from "../http";
import { assertIsPlayerOrCoach, readablePlayerIds, requireRole } from "../authz";
import { loadLastLogged } from "../coach/loadLastLogged";
import { REMINDER_SELECT } from "../stringSetups/restringReminder";
import { summariseTeam, windowsAt } from "./overview";
import { effectiveResult, readScoreSets } from "../stats/setRules";

export const teamsRouter = Router();
teamsRouter.use(requireAuth);

const createSchema = z.object({
  name: z.string().min(1),
  coachId: z.string().optional(), // ignored — owner is always the current user
  description: z.string().optional(), // accepted for compatibility; not persisted
});

const updateSchema = z.object({ name: z.string().min(1).optional() });

/** One player or several; several are added together or not at all. */
const addMembersSchema = z
  .union([
    z.object({ playerUserId: z.string().min(1) }).transform((b) => [b.playerUserId]),
    z.object({ playerUserIds: z.array(z.string().min(1)).min(1).max(50) }).transform((b) => b.playerUserIds),
  ])
  .transform((ids) => [...new Set(ids)]);

type TeamWithMembers = Team & { members: (TeamMember & { player: User })[] };

/** Map a Team row (with members) to the front-end `Team` shape. */
function present(t: TeamWithMembers) {
  return {
    id: t.id,
    name: t.name,
    coachId: t.coachId,
    players: t.members.map((m) => ({
      id: m.player.id,
      playerPublicId: m.player.publicId,
      firstName: m.player.firstName,
      lastName: m.player.lastName,
      connectedSince: m.joinedAt.toISOString(),
    })),
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

/**
 * A coach sees a member only while linked to them. When a link ends the
 * membership row stays (so a restored link restores the team), but the player
 * drops out of every answer this router gives, and so out of every number the
 * client counts from it.
 */
async function linkedOnly(teams: TeamWithMembers[], userId: string): Promise<TeamWithMembers[]> {
  if (teams.every((t) => t.members.length === 0)) return teams;
  const linked = new Set(await readablePlayerIds(userId));
  return teams.map((t) => ({ ...t, members: t.members.filter((m) => linked.has(m.playerId)) }));
}

async function presentFor(userId: string, team: TeamWithMembers) {
  return present((await linkedOnly([team], userId))[0]);
}

const withMembers = { members: { include: { player: true } } } as const;

async function ownedTeam(id: string, userId: string): Promise<TeamWithMembers> {
  const team = await prisma.team.findUnique({ where: { id }, include: withMembers });
  if (!team) throw new HttpError(404, "Team not found");
  if (team.coachId !== userId) throw new HttpError(403, "You do not own this team");
  return team;
}

// GET /api/teams — teams owned by the current coach.
teamsRouter.get(
  "/",
  asyncHandler(async (req: AuthedRequest, res) => {
    const rows = await prisma.team.findMany({
      where: { coachId: req.userId! },
      include: withMembers,
      orderBy: { createdAt: "desc" },
    });
    return ok(res, (await linkedOnly(rows, req.userId!)).map(present));
  }),
);

// GET /api/teams/:id
teamsRouter.get(
  "/:id",
  asyncHandler(async (req: AuthedRequest, res) => {
    return ok(res, await presentFor(req.userId!, await ownedTeam(req.params.id, req.userId!)));
  }),
);

// GET /api/teams/:id/overview — the group at a glance, for its coach.
//
// Every read below is scoped to the members this coach is linked to right now,
// and sessions to the ones this coach ran. Someone whose link has ended is in
// no count, including those for weeks when they were still linked.
teamsRouter.get(
  "/:id/overview",
  requireRole("coach"),
  asyncHandler(async (req: AuthedRequest, res) => {
    const me = req.userId!;
    const [team] = await linkedOnly([await ownedTeam(req.params.id, me)], me);
    const now = new Date();
    const windows = windowsAt(now);
    const ids = team.members.map((m) => m.playerId);
    const mine = { playerId: { in: ids } };

    const [lastLogged, sessions, matches, setups] = ids.length
      ? await Promise.all([
          loadLastLogged(ids, now),
          prisma.training.findMany({
            where: {
              coachId: me,
              status: { not: "cancelled" },
              startDate: { gte: windows.previous.from },
              endDate: { lte: now },
              participants: { some: mine },
            },
            select: {
              startDate: true,
              teamId: true,
              participants: { where: mine, select: { playerId: true, attendance: true } },
            },
          }),
          prisma.match.findMany({
            where: { ...mine, date: { gte: windows.previous.from, lte: now } },
            select: { playerId: true, date: true, result: true, scoreSets: true },
          }),
          prisma.stringSetup.findMany({
            where: mine,
            select: { ...REMINDER_SELECT, playerId: true, racketItemId: true },
          }),
        ])
      : [new Map(), [], [], []];

    const summary = summariseTeam({
      teamId: team.id,
      playerIds: ids,
      windows,
      sessions: sessions ?? [],
      // The same rule as the player's own Stats: an unrecorded result is read from the score.
      matches: (matches ?? []).map((m) => ({
        playerId: m.playerId,
        date: m.date,
        result: effectiveResult({ result: m.result, scoreSets: readScoreSets(m.scoreSets) }).result,
      })),
      setups: setups ?? [],
    });

    return ok(res, {
      team: present(team),
      windowDays: summary.windowDays,
      current: summary.current,
      previous: summary.previous,
      members: team.members.map((m) => ({
        id: m.player.id,
        firstName: m.player.firstName,
        lastName: m.player.lastName,
        lastLogged: lastLogged.get(m.playerId) ?? null,
        ...summary.members.get(m.playerId)!,
      })),
    });
  }),
);

// POST /api/teams
//
// Coach-only. This route used to make whoever held a token the team's coach, so
// any player or observer could create teams and own them — the Teams page being
// hidden from them in the UI is not a control. Everything below (`ownedTeam`)
// already assumes the owner is a coach.
teamsRouter.post(
  "/",
  requireRole("coach", "admin"),
  asyncHandler(async (req: AuthedRequest, res) => {
    const data = createSchema.parse(req.body);
    const team = await prisma.team.create({
      data: { name: data.name, coachId: req.userId! },
      include: withMembers,
    });
    return ok(res, present(team), "Team created", 201);
  }),
);

// PATCH /api/teams/:id
teamsRouter.patch(
  "/:id",
  asyncHandler(async (req: AuthedRequest, res) => {
    const data = updateSchema.parse(req.body);
    await ownedTeam(req.params.id, req.userId!);
    const team = await prisma.team.update({
      where: { id: req.params.id },
      data: { name: data.name },
      include: withMembers,
    });
    return ok(res, await presentFor(req.userId!, team), "Team updated");
  }),
);

// DELETE /api/teams/:id
teamsRouter.delete(
  "/:id",
  asyncHandler(async (req: AuthedRequest, res) => {
    await ownedTeam(req.params.id, req.userId!);
    await prisma.team.delete({ where: { id: req.params.id } });
    return ok(res, null, "Team deleted");
  }),
);

// POST /api/teams/:id/members — add one player or several to the team.
teamsRouter.post(
  "/:id/members",
  asyncHandler(async (req: AuthedRequest, res) => {
    const playerIds = addMembersSchema.parse(req.body);
    await ownedTeam(req.params.id, req.userId!);

    // Everybody is checked before anybody is written.
    for (const playerId of playerIds) {
      const player = await prisma.user.findUnique({ where: { id: playerId } });
      if (!player) throw new HttpError(404, "Player not found");
      if (player.role !== "player") throw new HttpError(400, "Only players can be added to a team");
      // The player's coach, not merely someone who may act for them: a coach who
      // is only this child's guardian could otherwise add a member that no read
      // here would ever show.
      await assertIsPlayerOrCoach(req.userId!, playerId);
    }

    await prisma.$transaction(
      playerIds.map((playerId) =>
        prisma.teamMember.upsert({
          where: { teamId_playerId: { teamId: req.params.id, playerId } },
          update: {},
          create: { teamId: req.params.id, playerId },
        }),
      ),
    );
    const team = await prisma.team.findUnique({ where: { id: req.params.id }, include: withMembers });
    return ok(res, await presentFor(req.userId!, team as TeamWithMembers), "Players added");
  }),
);

// DELETE /api/teams/:id/members/:playerId — remove a player from the team.
teamsRouter.delete(
  "/:id/members/:playerId",
  asyncHandler(async (req: AuthedRequest, res) => {
    await ownedTeam(req.params.id, req.userId!);
    await prisma.teamMember.deleteMany({
      where: { teamId: req.params.id, playerId: req.params.playerId },
    });
    const team = await prisma.team.findUnique({ where: { id: req.params.id }, include: withMembers });
    return ok(res, await presentFor(req.userId!, team as TeamWithMembers), "Player removed");
  }),
);
