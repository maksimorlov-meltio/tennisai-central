# E2E run
commit 2ce2cf43262331725224583f78ceb67d233acff4 · run 51628616478 · 2026-12-24T17:02:54.143Z

## Jobs
- api: {"migrate":"success","seed":"success","start":"success","sweep":"success","browser":"skipped","limits":"success"}
- checks: {"migrate":"success","seed":"success","start":"success","sweep":"skipped","browser":"success","limits":"skipped"}
- flows-desktop: {"migrate":"success","seed":"success","start":"success","sweep":"skipped","browser":"success","limits":"skipped"}
- flows-mobile: {"migrate":"success","seed":"success","start":"success","sweep":"skipped","browser":"success","limits":"skipped"}
- nav: {"migrate":"success","seed":"success","start":"success","sweep":"skipped","browser":"success","limits":"skipped"}
- routes: {"migrate":"success","seed":"success","start":"success","sweep":"skipped","browser":"success","limits":"skipped"}

## API sweep: 712 requests, 2 findings
- unexpected-4xx coach DELETE /api/trainings/cmy1swcvz000agww7421cwun9 -> 409 delete training {"message":"The register has been taken for this session, so it cannot be deleted. Cancel it instead — that keeps the register and the notes."}
- unexpected-4xx coach POST /api/sessions/propose -> 422 session builder: propose {"message":"The eligible drills cannot be stretched or shortened to 90 minutes within ±5 % (closest: 15).","code":"time_budget_unfit"}

## Navigation: 331 pages
| who | viewport | item | state | headings |
|---|---|---|---|---|
| new-player | desktop | Dashboard | ok | Welcome back, Pat / Get started / What to work on / Upcoming Schedule / My Tournaments / S |
| new-player | desktop | Notifications 5 | ok | Notifications |
| new-player | desktop | Matches | ok | Matches |
| new-player | desktop | Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / What adds more here |
| new-player | desktop | Tournaments | ok | Tournaments |
| new-player | desktop | Trainings | console:1 | Trainings / Fallback session |
| new-player | desktop | Training plans | ok | Training plans |
| new-player | desktop | Training requests | ok | Training Requests |
| new-player | desktop | Calendar | ok | Calendar / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| new-player | desktop | Equipment | ok | Equipment / Synthetic Racket 98 |
| new-player | desktop | Finance | ok | Finance |
| new-player | desktop | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| new-player | desktop | Academy | ok | Academy / Synthetic Academy desktop |
| new-player | desktop | in-page link /profile | ok | My Profile / Profile Information / Profile photo / Profile questionnaire / Where you compe |
| new-player | desktop | language | ok | Hola de nuevo, Pat / Primeros pasos / En qué trabajar / Lo que viene / Mis torneos / Estad |
| new-player | desktop | theme | ok | Welcome back, Pat / Get started / What to work on / Upcoming Schedule / My Tournaments / S |
| new-player | desktop | search | ok | Calendar / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| new-player | desktop | collapse-sidebar | ok | Welcome back, Pat / Get started / What to work on / Upcoming Schedule / My Tournaments / S |
| new-player | desktop | logout | ok | Welcome back |
| new-coach | desktop | Dashboard | ok | Welcome back, Coach SyntheticD / Get started / Connected Players / Pending Requests / My T |
| new-coach | desktop | Notifications 3 | ok | Notifications |
| new-coach | desktop | Players | ok | My Players / PS Pat SyntheticD |
| new-coach | desktop | Teams | ok | Teams |
| new-coach | desktop | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| new-coach | desktop | Academy | ok | Academy / Synthetic Academy desktop |
| new-coach | desktop | Trainings 1 | ok | Trainings / Fallback session |
| new-coach | desktop | Session Builder | ok | Session Builder / Coach preferences |
| new-coach | desktop | Training plans | ok | Training plans |
| new-coach | desktop | Training requests | ok | Training Requests |
| new-coach | desktop | Calendar | ok | Calendar / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| new-coach | desktop | Tournaments | ok | Tournaments |
| new-coach | desktop | Finance | console:1 | Finance |
| new-coach | desktop | in-page link /players/cmy1sx7zj0001jw7esvv95cjt | ok | Pat SyntheticD / Briefing / Since your last session / Not being logged / Change over time  |
| new-coach | desktop | in-page link /trainings?filter=past&review=cmy1sxwdt000djw7egfcplv7j | ok | Trainings / Fallback session |
| new-coach | desktop | in-page link /teams/cmy1syduk000bh94uiimjf3wd | ok | Synthetic Squad / Players / Group progress |
| new-coach | desktop | in-page link /academy/members | ok | Academy members / Invite someone / Members and invitations |
| new-coach | desktop | in-page link /academy/structure | ok | Academy structure / No academy coach (0) / Coach load / Casey SyntheticD |
| new-coach | desktop | language | 4xx:404 /api/players/cmy1sx7zj0001jw7esvv95cjt/photo; console:1 | Hola de nuevo, SyntheticD / Primeros pasos / Jugadores conectados / Solicitudes pendientes |
| new-coach | desktop | theme | 4xx:404 /api/players/cmy1sx7zj0001jw7esvv95cjt/photo; console:1 | Welcome back, Coach SyntheticD / Get started / Connected Players / Pending Requests / My T |
| new-coach | desktop | search | 4xx:404 /api/players/cmy1sx7zj0001jw7esvv95cjt/photo; console:1 | Calendar / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| new-coach | desktop | collapse-sidebar | 4xx:404 /api/players/cmy1sx7zj0001jw7esvv95cjt/photo; console:1 | Welcome back, Coach SyntheticD / Get started / Connected Players / Pending Requests / My T |
| new-coach | desktop | logout | 4xx:404 /api/players/cmy1sx7zj0001jw7esvv95cjt/photo; console:1 | Welcome back |
| new-parent | desktop | Dashboard | 4xx:403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance/summary; console:1 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| new-parent | desktop | Notifications 1 | ok | Notifications |
| new-parent | desktop | My child | ok | Pat SyntheticD / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournam |
| new-parent | desktop | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| new-parent | desktop | Calendar | ok | Calendar / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| new-parent | desktop | Tournaments | ok | Tournaments |
| new-parent | desktop | Finance | spinners:1; 4xx:403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance/summary 403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance; console:3 |  |
| new-parent | desktop | in-page link /child?child=cmy1sx7zj0001jw7esvv95cjt | ok | Pat SyntheticD / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournam |
| new-parent | desktop | language | 4xx:403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance/summary; console:2 | Hola, Morgan / Jugadores conectados / Agenda del jugador / Torneos del jugador / Finanzas  |
| new-parent | desktop | theme | 4xx:403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance/summary; console:2 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| new-parent | desktop | search | 4xx:403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance/summary; console:2 | Calendar / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| new-parent | desktop | collapse-sidebar | 4xx:403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance/summary; console:2 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| new-parent | desktop | logout | 4xx:403 /api/players/cmy1sx7zj0001jw7esvv95cjt/finance/summary; console:1 | Welcome back |
| new-player | mobile | Home | ok | Welcome back, Pat / Get started / What to work on / Upcoming Schedule / My Tournaments / S |
| new-player | mobile | Training | ok | Trainings / Training with Pat SyntheticM |
| new-player | mobile | Training strip > Trainings | ok | Trainings / Training with Pat SyntheticM |
| new-player | mobile | Training strip > Training plans | ok | Training plans |
| new-player | mobile | Training strip > Training requests | ok | Training Requests |
| new-player | mobile | Matches | ok | Matches |
| new-player | mobile | Matches strip > Matches | ok | Matches |
| new-player | mobile | Matches strip > Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| new-player | mobile | Matches strip > Tournaments | ok | Tournaments |
| new-player | mobile | Gear | ok | Equipment / Synthetic Racket 98 |
| new-player | mobile | Notifications 5 | ok | Notifications |
| new-player | mobile | Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| new-player | mobile | Stats strip > Matches | ok | Matches |
| new-player | mobile | Stats strip > Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| new-player | mobile | Stats strip > Tournaments | ok | Tournaments |
| new-player | mobile | Tournaments | ok | Tournaments |
| new-player | mobile | Tournaments strip > Matches | ok | Matches |
| new-player | mobile | Tournaments strip > Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| new-player | mobile | Tournaments strip > Tournaments | ok | Tournaments |
| new-player | mobile | Training plans | ok | Training plans |
| new-player | mobile | Training plans strip > Trainings | ok | Trainings / Training with Pat SyntheticM |
| new-player | mobile | Training plans strip > Training plans | ok | Training plans |
| new-player | mobile | Training plans strip > Training requests | ok | Training Requests |
| new-player | mobile | Training requests | ok | Training Requests |
| new-player | mobile | Training requests strip > Trainings | ok | Trainings / Training with Pat SyntheticM |
| new-player | mobile | Training requests strip > Training plans | ok | Training plans |
| new-player | mobile | Training requests strip > Training requests | ok | Training Requests |
| new-player | mobile | Calendar | ok | Calendar |
| new-player | mobile | Finance | ok | Finance |
| new-player | mobile | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| new-player | mobile | Academy | ok | Academy / Synthetic Academy mobile |
| new-player | mobile | My Profile | ok | My Profile / Profile Information / Profile photo / Profile questionnaire / Where you compe |
| new-player | mobile | Notification settings | ok | Notification Settings / Preferences |
| new-player | mobile | language | ok | Hola de nuevo, Pat / Primeros pasos / En qué trabajar / Lo que viene / Mis torneos / Estad |
| new-player | mobile | theme | ok | Welcome back, Pat / Get started / What to work on / Upcoming Schedule / My Tournaments / S |
| new-player | mobile | search | ok | Calendar |
| new-player | mobile | bell | ok | Notifications |
| new-player | mobile | logout | ok | Welcome back |
| new-coach | mobile | Home | ok | Welcome back, Coach SyntheticM / Get started / Connected Players / Pending Requests / My T |
| new-coach | mobile | Players | ok | My Players / PS Pat SyntheticM |
| new-coach | mobile | Players strip > Players | ok | My Players / PS Pat SyntheticM |
| new-coach | mobile | Players strip > Teams | ok | Teams |
| new-coach | mobile | Training 1 | ok | Trainings / Training with Pat SyntheticM |
| new-coach | mobile | Training 1 strip > Trainings 1 | ok | Trainings / Training with Pat SyntheticM |
| new-coach | mobile | Training 1 strip > Session Builder | ok | Session Builder / Coach preferences |
| new-coach | mobile | Training 1 strip > Training plans | ok | Training plans |
| new-coach | mobile | Training 1 strip > Training requests | ok | Training Requests |
| new-coach | mobile | Calendar | ok | Calendar |
| new-coach | mobile | Notifications 3 | ok | Notifications |
| new-coach | mobile | Teams | ok | Teams |
| new-coach | mobile | Teams strip > Players | ok | My Players / PS Pat SyntheticM |
| new-coach | mobile | Teams strip > Teams | ok | Teams |
| new-coach | mobile | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| new-coach | mobile | Academy | ok | Academy / Synthetic Academy mobile |
| new-coach | mobile | Session Builder | ok | Session Builder / Coach preferences |
| new-coach | mobile | Session Builder strip > Trainings 1 | ok | Trainings / Training with Pat SyntheticM |
| new-coach | mobile | Session Builder strip > Session Builder | ok | Session Builder / Coach preferences |
| new-coach | mobile | Session Builder strip > Training plans | ok | Training plans |
| new-coach | mobile | Session Builder strip > Training requests | ok | Training Requests |
| new-coach | mobile | Training plans | ok | Training plans |
| new-coach | mobile | Training plans strip > Trainings 1 | ok | Trainings / Training with Pat SyntheticM |
| new-coach | mobile | Training plans strip > Session Builder | ok | Session Builder / Coach preferences |
| new-coach | mobile | Training plans strip > Training plans | ok | Training plans |
| new-coach | mobile | Training plans strip > Training requests | ok | Training Requests |
| new-coach | mobile | Training requests | ok | Training Requests |
| new-coach | mobile | Training requests strip > Trainings 1 | ok | Trainings / Training with Pat SyntheticM |
| new-coach | mobile | Training requests strip > Session Builder | ok | Session Builder / Coach preferences |
| new-coach | mobile | Training requests strip > Training plans | ok | Training plans |
| new-coach | mobile | Training requests strip > Training requests | ok | Training Requests |
| new-coach | mobile | Tournaments | ok | Tournaments |
| new-coach | mobile | Finance | ok | Finance |
| new-coach | mobile | My Profile | ok | My Profile / Profile Information / Profile photo / Profile questionnaire / Tournament cale |
| new-coach | mobile | Notification settings | ok | Notification Settings / Preferences |
| new-coach | mobile | in-page link /players/cmy1sxci10001ukvo08eg2nvt | ok | Pat SyntheticM / Briefing / Since your last session / Not being logged / Change over time  |
| new-coach | mobile | in-page link /trainings?filter=past&review=cmy1sy0lj000dukvo56zi0x68 | ok | Trainings / Training with Pat SyntheticM |
| new-coach | mobile | in-page link /teams/cmy1syy7c0001xycbqsz8qo30 | ok | Synthetic Squad / Players / Group progress |
| new-coach | mobile | in-page link /academy/members | ok | Academy members / Invite someone / Members and invitations |
| new-coach | mobile | in-page link /academy/structure | ok | Academy structure / No academy coach (0) / Coach load / Casey SyntheticM |
| new-coach | mobile | language | 4xx:404 /api/players/cmy1sxci10001ukvo08eg2nvt/photo; console:1 | Hola de nuevo, SyntheticM / Primeros pasos / Jugadores conectados / Solicitudes pendientes |
| new-coach | mobile | theme | 4xx:404 /api/players/cmy1sxci10001ukvo08eg2nvt/photo; console:1 | Welcome back, Coach SyntheticM / Get started / Connected Players / Pending Requests / My T |
| new-coach | mobile | search | 4xx:404 /api/players/cmy1sxci10001ukvo08eg2nvt/photo; console:1 | Calendar |
| new-coach | mobile | bell | 4xx:404 /api/players/cmy1sxci10001ukvo08eg2nvt/photo; console:1 | Notifications |
| new-coach | mobile | logout | 4xx:404 /api/players/cmy1sxci10001ukvo08eg2nvt/photo; console:1 | Welcome back |
| new-parent | mobile | Home | 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:1 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| new-parent | mobile | My child | ok | Pat SyntheticM / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournam |
| new-parent | mobile | Calendar | ok | Calendar |
| new-parent | mobile | Events | ok | Tournaments |
| new-parent | mobile | Notifications 1 | ok | Notifications |
| new-parent | mobile | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| new-parent | mobile | Finance | spinners:1; 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance 403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:2 |  |
| new-parent | mobile | My Profile | 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance 403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:2 | My Profile / Profile Information / Profile photo / Profile questionnaire / Tournament cale |
| new-parent | mobile | Notification settings | ok | Notification Settings / Preferences |
| new-parent | mobile | in-page link /child?child=cmy1sxci10001ukvo08eg2nvt | ok | Pat SyntheticM / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournam |
| new-parent | mobile | language | 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:2 | Hola, Morgan / Jugadores conectados / Agenda del jugador / Torneos del jugador / Finanzas  |
| new-parent | mobile | theme | 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:2 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| new-parent | mobile | search | 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:2 | Calendar |
| new-parent | mobile | bell | 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:1 | Notifications |
| new-parent | mobile | logout | 4xx:403 /api/players/cmy1sxci10001ukvo08eg2nvt/finance/summary; console:2 | Welcome back |
| player | mobile | Home | ok | Welcome back, Alex / Get started / What to work on / Upcoming Schedule / My Tournaments /  |
| player | mobile | Training | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| player | mobile | Training strip > Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| player | mobile | Training strip > Training plans | ok | Training plans |
| player | mobile | Training strip > Training requests | ok | Training Requests / Individual Training |
| player | mobile | Matches | ok | Matches |
| player | mobile | Matches strip > Matches | ok | Matches |
| player | mobile | Matches strip > Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| player | mobile | Matches strip > Tournaments | ok | Tournaments |
| player | mobile | Gear | ok | Equipment / Pro Staff 97 / Court FF 3 |
| player | mobile | Notifications 1 | ok | Notifications |
| player | mobile | Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| player | mobile | Stats strip > Matches | ok | Matches |
| player | mobile | Stats strip > Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| player | mobile | Stats strip > Tournaments | ok | Tournaments |
| player | mobile | Tournaments | ok | Tournaments |
| player | mobile | Tournaments strip > Matches | ok | Matches |
| player | mobile | Tournaments strip > Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| player | mobile | Tournaments strip > Tournaments | ok | Tournaments |
| player | mobile | Training plans | ok | Training plans |
| player | mobile | Training plans strip > Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| player | mobile | Training plans strip > Training plans | ok | Training plans |
| player | mobile | Training plans strip > Training requests | ok | Training Requests / Individual Training |
| player | mobile | Training requests | ok | Training Requests / Individual Training |
| player | mobile | Training requests strip > Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| player | mobile | Training requests strip > Training plans | ok | Training plans |
| player | mobile | Training requests strip > Training requests | ok | Training Requests / Individual Training |
| player | mobile | Calendar | ok | Calendar |
| player | mobile | Finance | ok | Finance |
| player | mobile | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| player | mobile | Academy | ok | Academy / Center Court Academy |
| player | mobile | My Profile | ok | My Profile / Profile Information / Profile photo / Profile questionnaire / Where you compe |
| player | mobile | Notification settings | ok | Notification Settings / Preferences |
| player | mobile | language | ok | Hola de nuevo, Alex / Primeros pasos / En qué trabajar / Lo que viene / Mis torneos / Esta |
| player | mobile | theme | ok | Welcome back, Alex / Get started / What to work on / Upcoming Schedule / My Tournaments /  |
| player | mobile | search | ok | Calendar |
| player | mobile | bell | ok | Notifications |
| player | mobile | logout | ok | Welcome back |
| coach | mobile | Home | ok | Welcome back, Coach Smith / Get started / Connected Players / Pending Requests / My Teams  |
| coach | mobile | Players | ok | My Players / AR Alex Rivera |
| coach | mobile | Players strip > Players | ok | My Players / AR Alex Rivera |
| coach | mobile | Players strip > Teams | ok | Teams |
| coach | mobile | Training | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | mobile | Training strip > Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | mobile | Training strip > Session Builder | ok | Session Builder / Coach preferences |
| coach | mobile | Training strip > Training plans | ok | Training plans |
| coach | mobile | Training strip > Training requests | ok | Training Requests / Alex Rivera |
| coach | mobile | Calendar | ok | Calendar |
| coach | mobile | Notifications | ok | Notifications |
| coach | mobile | Teams | ok | Teams |
| coach | mobile | Teams strip > Players | ok | My Players / AR Alex Rivera |
| coach | mobile | Teams strip > Teams | ok | Teams |
| coach | mobile | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| coach | mobile | Academy | ok | Academy / Center Court Academy |
| coach | mobile | Session Builder | ok | Session Builder / Coach preferences |
| coach | mobile | Session Builder strip > Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | mobile | Session Builder strip > Session Builder | ok | Session Builder / Coach preferences |
| coach | mobile | Session Builder strip > Training plans | ok | Training plans |
| coach | mobile | Session Builder strip > Training requests | ok | Training Requests / Alex Rivera |
| coach | mobile | Training plans | ok | Training plans |
| coach | mobile | Training plans strip > Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | mobile | Training plans strip > Session Builder | ok | Session Builder / Coach preferences |
| coach | mobile | Training plans strip > Training plans | ok | Training plans |
| coach | mobile | Training plans strip > Training requests | ok | Training Requests / Alex Rivera |
| coach | mobile | Training requests | ok | Training Requests / Alex Rivera |
| coach | mobile | Training requests strip > Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | mobile | Training requests strip > Session Builder | ok | Session Builder / Coach preferences |
| coach | mobile | Training requests strip > Training plans | ok | Training plans |
| coach | mobile | Training requests strip > Training requests | ok | Training Requests / Alex Rivera |
| coach | mobile | Tournaments | ok | Tournaments |
| coach | mobile | Finance | ok | Finance / What each tournament cost |
| coach | mobile | My Profile | ok | My Profile / Profile Information / Profile photo / Profile questionnaire / Tournament cale |
| coach | mobile | Notification settings | ok | Notification Settings / Preferences |
| coach | mobile | in-page link /players/p1 | ok | Alex Rivera / Briefing / Since your last session / Not being logged / Change over time / O |
| coach | mobile | in-page link /trainings?player=p1 | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | mobile | in-page link /teams/team-1 | ok | Rising Stars / Players / Group progress |
| coach | mobile | in-page link /academy/members | ok | Academy members / Invite someone / Members and invitations |
| coach | mobile | in-page link /academy/structure | ok | Academy structure / No academy coach (0) / Coach load / Jordan Smith |
| coach | mobile | language | 4xx:404 /api/players/p1/photo; console:1 | Hola de nuevo, Smith / Primeros pasos / Jugadores conectados / Solicitudes pendientes / Mi |
| coach | mobile | theme | 4xx:404 /api/players/p1/photo; console:1 | Welcome back, Coach Smith / Get started / Connected Players / Pending Requests / My Teams  |
| coach | mobile | search | 4xx:404 /api/players/p1/photo; console:1 | Calendar |
| coach | mobile | bell | 4xx:404 /api/players/p1/photo; console:1 | Notifications |
| coach | mobile | logout | 4xx:404 /api/players/p1/photo; console:1 | Welcome back |
| parent | mobile | Home | 4xx:403 /api/players/p1/finance/summary; console:1 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| parent | mobile | My child | ok | Alex Rivera / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournament |
| parent | mobile | Calendar | ok | Calendar |
| parent | mobile | Events | ok | Tournaments |
| parent | mobile | Notifications | ok | Notifications |
| parent | mobile | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| parent | mobile | Finance | ok | Finance |
| parent | mobile | My Profile | ok | My Profile / Profile Information / Profile photo / Profile questionnaire / Tournament cale |
| parent | mobile | Notification settings | ok | Notification Settings / Preferences |
| parent | mobile | in-page link /child?child=p1 | ok | Alex Rivera / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournament |
| parent | mobile | language | 4xx:403 /api/players/p1/finance/summary; console:2 | Hola, Morgan / Jugadores conectados / Agenda del jugador / Torneos del jugador / Finanzas  |
| parent | mobile | theme | 4xx:403 /api/players/p1/finance/summary; console:2 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| parent | mobile | search | 4xx:403 /api/players/p1/finance/summary; console:2 | Calendar |
| parent | mobile | bell | 4xx:403 /api/players/p1/finance/summary; console:1 | Notifications |
| parent | mobile | logout | 4xx:403 /api/players/p1/finance/summary; console:2 | Welcome back |
| admin | mobile | Home | ok | Admin Dashboard / Get started |
| admin | mobile | Academy | ok | Academy / Create your academy |
| admin | mobile | Connect | ok | Your connections / YOUR ID / Incoming Requests |
| admin | mobile | Events | ok | Tournaments / Showing everything, because there is nothing to narrow to yet / hztennis1225 |
| admin | mobile | Notifications | ok | Notifications |
| admin | mobile | System Alerts | ok | Admin Management |
| admin | mobile | Notification settings | ok | Notification Settings / Preferences |
| admin | mobile | in-page link /dashboard/admin | ok | Admin Dashboard / Get started |
| admin | mobile | language | ok | Panel de administración / Primeros pasos |
| admin | mobile | theme | ok | Admin Dashboard / Get started |
| admin | mobile | search | ok | $portime Prize Money April #1 (With Electronic Line Calling) / Playing conditions / WEATHE |
| admin | mobile | bell | ok | Notifications |
| admin | mobile | logout | ok | Welcome back |
| player | desktop | Dashboard | ok | Welcome back, Alex / Get started / What to work on / Upcoming Schedule / My Tournaments /  |
| player | desktop | Notifications 1 | ok | Notifications |
| player | desktop | Matches | ok | Matches |
| player | desktop | Stats | ok | Statistics / Your record / What went wrong most, lately / By surface / Opponents played /  |
| player | desktop | Tournaments | ok | Tournaments |
| player | desktop | Trainings | console:1 | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| player | desktop | Training plans | ok | Training plans |
| player | desktop | Training requests | ok | Training Requests / Individual Training |
| player | desktop | Calendar | ok | Calendar / UPCOMING / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| player | desktop | Equipment | ok | Equipment / Pro Staff 97 / Court FF 3 |
| player | desktop | Finance | ok | Finance |
| player | desktop | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| player | desktop | Academy | ok | Academy / Center Court Academy |
| player | desktop | in-page link /profile | ok | My Profile / Profile Information / Profile photo / Profile questionnaire / Where you compe |
| player | desktop | language | ok | Hola de nuevo, Alex / Primeros pasos / En qué trabajar / Lo que viene / Mis torneos / Esta |
| player | desktop | theme | ok | Welcome back, Alex / Get started / What to work on / Upcoming Schedule / My Tournaments /  |
| player | desktop | search | ok | Calendar / UPCOMING / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| player | desktop | collapse-sidebar | ok | Welcome back, Alex / Get started / What to work on / Upcoming Schedule / My Tournaments /  |
| player | desktop | logout | ok | Welcome back |
| coach | desktop | Dashboard | ok | Welcome back, Coach Smith / Get started / Connected Players / Pending Requests / My Teams  |
| coach | desktop | Notifications | ok | Notifications |
| coach | desktop | Players | ok | My Players / AR Alex Rivera |
| coach | desktop | Teams | ok | Teams |
| coach | desktop | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| coach | desktop | Academy | ok | Academy / Center Court Academy |
| coach | desktop | Trainings | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | desktop | Session Builder | ok | Session Builder / Coach preferences |
| coach | desktop | Training plans | ok | Training plans |
| coach | desktop | Training requests | ok | Training Requests / Alex Rivera |
| coach | desktop | Calendar | ok | Calendar / UPCOMING / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| coach | desktop | Tournaments | ok | Tournaments |
| coach | desktop | Finance | console:1 | Finance / What each tournament cost |
| coach | desktop | in-page link /players/p1 | ok | Alex Rivera / Briefing / Since your last session / Not being logged / Change over time / O |
| coach | desktop | in-page link /trainings?player=p1 | ok | Trainings / Serve & Volley Fundamentals / Baseline Consistency Drill |
| coach | desktop | in-page link /teams/team-1 | ok | Rising Stars / Players / Group progress |
| coach | desktop | in-page link /academy/members | ok | Academy members / Invite someone / Members and invitations |
| coach | desktop | in-page link /academy/structure | ok | Academy structure / No academy coach (0) / Coach load / Jordan Smith |
| coach | desktop | language | 4xx:404 /api/players/p1/photo; console:1 | Hola de nuevo, Smith / Primeros pasos / Jugadores conectados / Solicitudes pendientes / Mi |
| coach | desktop | theme | 4xx:404 /api/players/p1/photo; console:1 | Welcome back, Coach Smith / Get started / Connected Players / Pending Requests / My Teams  |
| coach | desktop | search | 4xx:404 /api/players/p1/photo; console:1 | Calendar / UPCOMING / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| coach | desktop | collapse-sidebar | 4xx:404 /api/players/p1/photo; console:1 | Welcome back, Coach Smith / Get started / Connected Players / Pending Requests / My Teams  |
| coach | desktop | logout | 4xx:404 /api/players/p1/photo; console:1 | Welcome back |
| parent | desktop | Dashboard | 4xx:403 /api/players/p1/finance/summary; console:1 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| parent | desktop | Notifications | ok | Notifications |
| parent | desktop | My child | ok | Alex Rivera / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournament |
| parent | desktop | Connections | ok | Connections & Requests / YOUR ID / Incoming Requests |
| parent | desktop | Calendar | ok | Calendar / UPCOMING / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| parent | desktop | Tournaments | ok | Tournaments |
| parent | desktop | Finance | console:1 | Finance |
| parent | desktop | in-page link /child?child=p1 | ok | Alex Rivera / Next 7 days / Trainings / UPCOMING / PAST / Matches and results / Tournament |
| parent | desktop | language | 4xx:403 /api/players/p1/finance/summary; console:2 | Hola, Morgan / Jugadores conectados / Agenda del jugador / Torneos del jugador / Finanzas  |
| parent | desktop | theme | 4xx:403 /api/players/p1/finance/summary; console:2 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| parent | desktop | search | 4xx:403 /api/players/p1/finance/summary; console:2 | Calendar / UPCOMING / EVENT TYPES / TOURNAMENT CALENDARS / STATUS |
| parent | desktop | collapse-sidebar | 4xx:403 /api/players/p1/finance/summary; console:2 | Welcome, Morgan / Connected Players / Player Schedule / Player Tournaments / Player Financ |
| parent | desktop | logout | 4xx:403 /api/players/p1/finance/summary; console:1 | Welcome back |
| admin | desktop | Dashboard | ok | Admin Dashboard / Get started |
| admin | desktop | Notifications | ok | Notifications |
| admin | desktop | Academy | ok | Academy / Create your academy |
| admin | desktop | Connections | ok | Your connections / YOUR ID / Incoming Requests |
| admin | desktop | Tournaments | ok | Tournaments / Showing everything, because there is nothing to narrow to yet / hztennis1225 |
| admin | desktop | System Alerts | console:1 | Admin Management |
| admin | desktop | in-page link /dashboard/admin | ok | Admin Dashboard / Get started |
| admin | desktop | language | ok | Panel de administración / Primeros pasos |
| admin | desktop | theme | ok | Admin Dashboard / Get started |
| admin | desktop | search | ok | $portime Prize Money April #1 (With Electronic Line Calling) / Playing conditions / WEATHE |
| admin | desktop | collapse-sidebar | ok | Admin Dashboard / Get started |
| admin | desktop | logout | ok | Welcome back |

## Flows: 88 steps, 0 failed
- ok   [desktop] signup/coach-signup: T Tennis AI EN The whole season, on one court. Account created You can sign in now. Go to login | alerts  | shots/flow-desktop-signup-000-coach-signup.jpg
- ok   [desktop] signup/coach-first-login: onboarding dialog skipped | alerts  | shots/flow-desktop-signup-001-coach-first-login.jpg
- ok   [desktop] signup/coach-empty-dashboard: Welcome back, Coach SyntheticD Manage your players, teams, and training schedule. Create Team New Training Get started 0 of 3 done — a few steps and the app starts working for you Add a player Send a request with the player's public ID, or approve an incoming one. Connections Plan a session Build dr | alerts  | shots/flow-desktop-signup-002-coach-empty-dashboard.jpg
- ok   [desktop] signup/coach-find-own-id: ID TAI-C-1IYYWK; shown on Connections page: true | alerts  | shots/flow-desktop-signup-003-coach-find-own-id.jpg
- ok   [desktop] signup/player-signup: T Tennis AI EN The whole season, on one court. Account created You can sign in now. Go to login | alerts  | shots/flow-desktop-signup-004-player-signup.jpg
- ok   [desktop] signup/player-first-login: onboarding dialog skipped | alerts  | shots/flow-desktop-signup-005-player-first-login.jpg
- ok   [desktop] signup/player-empty-dashboard: Welcome back, Pat Here's your tennis overview for today. Get started 0 of 3 done — a few steps and the app starts working for you Complete your profile Set your playing level and preferred surface. Profile Connect a coach Approve or send a request so your coach can plan with you. Connections Add a t | alerts  | shots/flow-desktop-signup-006-player-empty-dashboard.jpg
- ok   [desktop] signup/player-find-own-id: ID TAI-P-EIYCST; shown on Connections page: true | alerts  | shots/flow-desktop-signup-007-player-find-own-id.jpg
- ok   [desktop] signup/parent-signup: T Tennis AI EN The whole season, on one court. Account created You can sign in now. Go to login | alerts  | shots/flow-desktop-signup-008-parent-signup.jpg
- ok   [desktop] signup/parent-first-login: onboarding dialog skipped | alerts  | shots/flow-desktop-signup-009-parent-first-login.jpg
- ok   [desktop] signup/parent-empty-dashboard: Welcome, Morgan Viewing connected player's progress. Read-only You have read-only access. You can view but not edit any data. Get started 0 of 2 done — a few steps and the app starts working for you Link your child Send a request with your child's public ID, or approve the one they sent you. Connect | alerts  | shots/flow-desktop-signup-010-parent-empty-dashboard.jpg
- ok   [desktop] signup/parent-find-own-id: ID TAI-F-1LD9JE; shown on Connections page: true | alerts  | shots/flow-desktop-signup-011-parent-find-own-id.jpg
- ok   [desktop] a-connect/coach-finds-player-by-id: request sent | alerts  | shots/flow-desktop-a-connect-012-coach-finds-player-by-id.jpg
- ok   [desktop] a-connect/player-sees-notification: notification listed | alerts  | shots/flow-desktop-a-connect-013-player-sees-notification.jpg
- ok   [desktop] a-connect/player-approves: Connections & Requests Approve or reject connection requests from coaches and fans. New Request YOUR ID TAI-P-EIYCST Copy ID Give this to your coach or parent so they can send you a connection request. 0 Incoming 0 Sent 1 Active 0 Revoked Incoming Sent Active Revoked Incoming Requests 0 pending No i | alerts  | shots/flow-desktop-a-connect-014-player-approves.jpg
- ok   [desktop] a-connect/coach-sees-player-on-players: My Players Players with active connections to you. Connect Player PS Pat SyntheticD TAI-P-EIYCST Connected since 12/24/2026 Nothing logged yet No team Nothing scheduled yet Active Player file Actions | alerts  | shots/flow-desktop-a-connect-015-coach-sees-player-on-players.jpg
- ok   [desktop] a-connect/coach-opens-player-file: All players Pat SyntheticD Nothing logged yet Actions Last session None yet Last match None logged Oldest strings None logged Spent in 2026 None logged Briefing What to work on, from fixed rules over the logged data. Not enough logged by or about Pat to say anything yet. Last 180 days: 0 won, 0 lost | alerts  | shots/flow-desktop-a-connect-016-coach-opens-player-file.jpg
- ok   [desktop] b-quick/desktop-has-no-quick-actions: quick-action buttons visible at 1280px: false | alerts  | shots/flow-desktop-b-quick-017-desktop-has-no-quick-actions.jpg
- ok   [desktop] c-stats/player-logs-match-on-matches-page-1: Matches 1 match logged — your statistics are computed from these. Log match Opponent not recorded WIN 6-3 Dec 24, 2026 · Hard · Outdoor · Best of 3 | alerts  | shots/flow-desktop-c-stats-018-player-logs-match-on-matches-page-1.jpg
- ok   [desktop] c-stats/player-logs-match-on-matches-page-2: Matches 2 matches logged — your statistics are computed from these. Log match Opponent not recorded LOSS 4-6 Dec 24, 2026 · Hard · Outdoor · Best of 3 Opponent not recorded WIN 6-3 Dec 24, 2026 · Hard · Outdoor · Best of 3 | alerts  | shots/flow-desktop-c-stats-019-player-logs-match-on-matches-page-2.jpg
- ok   [desktop] c-stats/player-logs-match-on-matches-page-3: Matches 2 matches logged — your statistics are computed from these. Log match Opponent not recorded LOSS 4-6 Dec 24, 2026 · Hard · Outdoor · Best of 3 Opponent not recorded WIN 6-3 Dec 24, 2026 · Hard · Outdoor · Best of 3 | alerts  | shots/flow-desktop-c-stats-020-player-logs-match-on-matches-page-3.jpg
- ok   [desktop] b-quick/player-adds-racket-on-equipment: racket added (dialog default category) | alerts  | shots/flow-desktop-b-quick-021-player-adds-racket-on-equipment.jpg
- ok   [desktop] b-quick/coach-sees-it-in-player-file: found in coach's player file: {"opponentName":false,"expense47":true,"tension22_5":false,"racket":true,"checkInEnergy":true} :: All players Pat SyntheticD Last logged now, Dec 24, 2026 · expense Actions Last session No feedback from Pat Dec 24 Last match Win 7-5 · Dec 24 Oldest strings None logged S | alerts  | shots/flow-desktop-b-quick-022-coach-sees-it-in-player-file.jpg
- ok   [desktop] b-quick/coach-finance-page: Finance Read-only Cost per tournament and per training hour for your players. See this player's expenses Cost per tournament and per training hour for this player. Their expense entries are in the player file; their income is never shown to you. Last 6 months Not enough recorded yet Insights appear  | alerts  | shots/flow-desktop-b-quick-023-coach-finance-page.jpg
- ok   [desktop] b-quick/coach-notifications: Notifications 1 unread notification Mark all read Notification settings All Unread (1) Archived Connection accepted Pat SyntheticD accepted your connection request. Dec 24, 4:54 PM | alerts  | shots/flow-desktop-b-quick-024-coach-notifications.jpg
- ok   [desktop] c-stats/player-opens-stats: Statistics Computed from the 3 matches you logged. Log match Your record Matches won 2 of 3 from 3 matches Sets won 2 of 3 from 3 matches Games won 17 of 31 from 3 matches Last results, newest first W L W No tie-break or deciding set so far. What went wrong most, lately Tags the player and the coach | alerts  | shots/flow-desktop-c-stats-025-player-opens-stats.jpg
- ok   [desktop] c-stats/player-opens-matches: Matches 3 matches logged — your statistics are computed from these. Log match Opponent not recorded WIN 7-5 Dec 24, 2026 · Hard · Outdoor · Best of 3 Opponent not recorded LOSS 4-6 Dec 24, 2026 · Hard · Outdoor · Best of 3 Opponent not recorded WIN 6-3 Dec 24, 2026 · Hard · Outdoor · Best of 3 | alerts  | shots/flow-desktop-c-stats-026-player-opens-matches.jpg
- ok   [desktop] d-team/coach-creates-team: team created | alerts  | shots/flow-desktop-d-team-027-coach-creates-team.jpg
- ok   [desktop] d-team/coach-opens-team-and-adds-player: Back to all teams Synthetic Squad Add players Schedule Calendar Team sessions, 28 days None recorded Turned up Not marked Matches, 28 days 2 won, 1 lost Nothing logged for a week Nobody Players The last 28 days. Sessions are the ones you ran. Pat SyntheticD Last logged now, Dec 24, 2026 · expense Se | alerts  | shots/flow-desktop-d-team-028-coach-opens-team-and-adds-player.jpg
- ok   [desktop] e-academy/coach-creates-academy: Academy Who belongs, and who coaches whom. Overview Members Structure Synthetic Academy desktop Academy admin Leave Members Structure | alerts  | shots/flow-desktop-e-academy-029-coach-creates-academy.jpg
- ok   [desktop] e-academy/coach-invites-player: Academy members Synthetic Academy desktop Overview Members Structure Invite someone Only your own active connections. They join when they accept. You have no connection left to invite. Connect with someone new Members and invitations Casey SyntheticD Academy admin · TAI-C-1IYYWK Only admin Pat Synth | alerts  | shots/flow-desktop-e-academy-030-coach-invites-player.jpg
- ok   [desktop] e-academy/player-accepts-invitation: Academy Who belongs, and who coaches whom. Synthetic Academy desktop Player Leave RUN BY Casey SyntheticD | alerts  | shots/flow-desktop-e-academy-031-player-accepts-invitation.jpg
- ok   [desktop] e-academy/coach-assigns-himself: coach options: Casey SyntheticD :: Academy structure Synthetic Academy desktop Overview Members Structure An assigned coach can see that player's record. A player can have at most three coaches, counting direct connections. No academy coach (0) Every player has an academy coach. Coach load Counts tr | alerts  | shots/flow-desktop-e-academy-032-coach-assigns-himself.jpg
- ok   [desktop] f-parent/parent-finds-child-by-id: request sent | alerts  | shots/flow-desktop-f-parent-033-parent-finds-child-by-id.jpg
- ok   [desktop] f-parent/player-approves-parent: Connections & Requests Approve or reject connection requests from coaches and fans. New Request YOUR ID TAI-P-EIYCST Copy ID Give this to your coach or parent so they can send you a connection request. 0 Incoming 0 Sent 2 Active 0 Revoked Incoming Sent Active Revoked Incoming Requests 0 pending No i | alerts  | shots/flow-desktop-f-parent-034-player-approves-parent.jpg
- ok   [desktop] f-parent/parent-opens-child-page: dashboard: Welcome, Morgan Viewing connected player's progress. Read-only You have read-only access. You can view but not edit any data. CONNECTED PLAYERS 1 PENDING REQUESTS 0 UPCOMING EVENTS 0 UNREAD NOTIFICATIONS 1 Connected Players Read-only 1 player you follow Manage PS Pat SyntheticD See their  | alerts  | shots/flow-desktop-f-parent-035-parent-opens-child-page.jpg
- ok   [desktop] f-parent/parent-after-link-calendar: Calendar Read-only Read-only view of the connected player's schedule. 1 events Export this month You have read-only access. You can view but not edit any data. Month Week Day December 2026 Today Types December 2026 M T W T F S S 30 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 | alerts  | shots/flow-desktop-f-parent-036-parent-after-link-calendar.jpg
- ok   [desktop] f-parent/parent-after-link-finance: Loading… | alerts  | shots/flow-desktop-f-parent-037-parent-after-link-finance.jpg
- ok   [desktop] f-parent/parent-after-link-tournaments: Tournaments Read-only Read-only view of connected player tournaments. Player View Browse All Map You have read-only access. You can view but not edit any data. All Surfaces All Categories All Countries All Players All Statuses Refresh tournaments Each chip names the feed that listed the event and wh | alerts  | shots/flow-desktop-f-parent-038-parent-after-link-tournaments.jpg
- ok   [desktop] f-parent/parent-after-link-connections: Connections & Requests Request access to follow a player's progress. New Request YOUR ID TAI-F-1LD9JE Copy ID Give this to your child so they can send you a connection request. 0 Incoming 0 Sent 1 Active 0 Revoked Incoming Sent Active Revoked Incoming Requests 0 pending No incoming requests Requests | alerts  | shots/flow-desktop-f-parent-039-parent-after-link-connections.jpg
- ok   [desktop] f-parent/parent-after-link-notifications: Notifications 1 unread notification Mark all read Notification settings All Unread (1) Archived Connection accepted Pat SyntheticD accepted your connection request. Dec 24, 4:55 PM | alerts  | shots/flow-desktop-f-parent-040-parent-after-link-notifications.jpg
- ok   [desktop] g-forgot/request-reset: T Tennis AI EN The whole season, on one court. Reset isn't available yet This server cannot send email, so it can't send a reset link. Your coach can't reset your password in the app either. Whoever runs this TennisAI server can make you a reset link: ask your coach to contact them. Back to login | alerts  | shots/flow-desktop-g-forgot-041-request-reset.jpg
- ok   [mobile] signup/coach-signup: T Tennis AI EN Account created You can sign in now. Go to login | alerts  | shots/flow-mobile-signup-000-coach-signup.jpg
- ok   [mobile] signup/coach-first-login: onboarding dialog skipped | alerts  | shots/flow-mobile-signup-001-coach-first-login.jpg
- ok   [mobile] signup/coach-empty-dashboard: TennisAI Coach Welcome back, Coach SyntheticM Manage your players, teams, and training schedule. Create Team New Training Get started 0 of 3 done — a few steps and the app starts working for you Add a player Send a request with the player's public ID, or approve an incoming one. Connections Plan a s | alerts  | shots/flow-mobile-signup-002-coach-empty-dashboard.jpg
- ok   [mobile] signup/coach-find-own-id: ID TAI-C-1I184A; shown on Connections page: true | alerts  | shots/flow-mobile-signup-003-coach-find-own-id.jpg
- ok   [mobile] signup/player-signup: T Tennis AI EN Account created You can sign in now. Go to login | alerts  | shots/flow-mobile-signup-004-player-signup.jpg
- ok   [mobile] signup/player-first-login: onboarding dialog skipped | alerts  | shots/flow-mobile-signup-005-player-first-login.jpg
- ok   [mobile] signup/player-empty-dashboard: TennisAI Player Welcome back, Pat Here's your tennis overview for today. Get started 0 of 3 done — a few steps and the app starts working for you Complete your profile Set your playing level and preferred surface. Profile Connect a coach Approve or send a request so your coach can plan with you. Con | alerts  | shots/flow-mobile-signup-006-player-empty-dashboard.jpg
- ok   [mobile] signup/player-find-own-id: ID TAI-P-17SK1E; shown on Connections page: true | alerts  | shots/flow-mobile-signup-007-player-find-own-id.jpg
- ok   [mobile] signup/parent-signup: T Tennis AI EN Account created You can sign in now. Go to login | alerts  | shots/flow-mobile-signup-008-parent-signup.jpg
- ok   [mobile] signup/parent-first-login: onboarding dialog skipped | alerts  | shots/flow-mobile-signup-009-parent-first-login.jpg
- ok   [mobile] signup/parent-empty-dashboard: TennisAI Parent Welcome, Morgan Viewing connected player's progress. Read-only You have read-only access. You can view but not edit any data. Get started 0 of 2 done — a few steps and the app starts working for you Link your child Send a request with your child's public ID, or approve the one they s | alerts  | shots/flow-mobile-signup-010-parent-empty-dashboard.jpg
- ok   [mobile] signup/parent-find-own-id: ID TAI-F-1FG9G4; shown on Connections page: true | alerts  | shots/flow-mobile-signup-011-parent-find-own-id.jpg
- ok   [mobile] a-connect/coach-finds-player-by-id: request sent | alerts  | shots/flow-mobile-a-connect-012-coach-finds-player-by-id.jpg
- ok   [mobile] a-connect/player-sees-notification: notification listed | alerts  | shots/flow-mobile-a-connect-013-player-sees-notification.jpg
- ok   [mobile] a-connect/player-approves: TennisAI Player 1 Connections & Requests Approve or reject connection requests from coaches and fans. New Request YOUR ID TAI-P-17SK1E Copy ID Give this to your coach or parent so they can send you a connection request. 0 Incoming 0 Sent 1 Active 0 Revoked Incoming Sent Active Revoked Incoming Reque | alerts  | shots/flow-mobile-a-connect-014-player-approves.jpg
- ok   [mobile] a-connect/coach-sees-player-on-players: TennisAI Coach 1 Players Teams My Players Players with active connections to you. Connect Player PS Pat SyntheticM TAI-P-17SK1E Connected since 12/24/2026 Nothing logged yet No team Nothing scheduled yet Active Player file Actions | alerts  | shots/flow-mobile-a-connect-015-coach-sees-player-on-players.jpg
- ok   [mobile] a-connect/coach-opens-player-file: TennisAI Coach 1 Players Teams All players Pat SyntheticM Nothing logged yet Actions Last session None yet Last match None logged Oldest strings None logged Spent in 2026 None logged Briefing What to work on, from fixed rules over the logged data. Not enough logged by or about Pat to say anything ye | alerts  | shots/flow-mobile-a-connect-016-coach-opens-player-file.jpg
- ok   [mobile] b-quick/coach-quick-log-training: Saved Who, when, how long. Saved First session on file with Pat SyntheticM. Done | alerts  | shots/flow-mobile-b-quick-017-coach-quick-log-training.jpg
- ok   [mobile] b-quick/player-session-checkin: Saved Energy and how it felt. Saved 1 session on your schedule so far this week. First check-in on file. With a second one we can set them side by side. Add more if you want Too easy Too hard Good pace Learned a lot Need more practice Fun session Fel | alerts  | shots/flow-mobile-b-quick-018-player-session-checkin.jpg
- ok   [mobile] b-quick/player-match-score-1: Saved Opponent, sets, result. Saved First match on file. With a second result on Hard we can show your record there. What needs work? Optional, up to 3. You and your coach can see these. Serve Return Forehand Backhand Net play Footwork Fitness Mental | alerts  | shots/flow-mobile-b-quick-019-player-match-score-1.jpg
- ok   [mobile] c-stats/player-match-score-2: Saved Opponent, sets, result. Saved 2 matches on file. Hard: you won 1 of 2 matches with a result. What needs work? Optional, up to 3. You and your coach can see these. Serve Return Forehand Backhand Net play Footwork Fitness Mental Tactics Condition | alerts  | shots/flow-mobile-c-stats-020-player-match-score-2.jpg
- ok   [mobile] c-stats/player-match-score-3: Saved Opponent, sets, result. Saved 3 matches on file. Hard: you won 2 of 3 matches with a result. What needs work? Optional, up to 3. You and your coach can see these. Serve Return Forehand Backhand Net play Footwork Fitness Mental Tactics Condition | alerts  | shots/flow-mobile-c-stats-021-player-match-score-3.jpg
- ok   [mobile] b-quick/player-string-job-with-no-racket: Log a string job Racket, string, tension. Add a racket first, then string jobs take a few seconds. Add a racket | alerts  | shots/flow-mobile-b-quick-022-player-string-job-with-no-racket.jpg
- ok   [mobile] b-quick/player-adds-racket-on-equipment: racket added (dialog default category) | alerts  | shots/flow-mobile-b-quick-023-player-adds-racket-on-equipment.jpg
- ok   [mobile] b-quick/player-string-job: Saved Racket, string, tension. Saved First string job on file for this racket. At the next one we can show how long this set stayed in. Your coach can see your string jobs. Done | alerts  | shots/flow-mobile-b-quick-024-player-string-job.jpg
- ok   [mobile] b-quick/player-expense: Saved Amount and what it was for. Saved First expense on file. The next one starts a monthly total. Set a season budget on Finance to see spending against your plan. Your coach can see this expense. Done | alerts  | shots/flow-mobile-b-quick-025-player-expense.jpg
- ok   [mobile] b-quick/coach-sees-it-in-player-file: found in coach's player file: {"opponentName":true,"expense47":true,"tension22_5":true,"racket":true,"checkInEnergy":true} :: TennisAI Coach 1 Players Teams All players Pat SyntheticM Last logged now, Dec 24, 2026 · expense Actions Last session Awful Dec 24 Last match Win 7-5 · Dec 24 Oldest strings | alerts  | shots/flow-mobile-b-quick-026-coach-sees-it-in-player-file.jpg
- ok   [mobile] b-quick/coach-finance-page: TennisAI Coach 1 Finance Read-only Cost per tournament and per training hour for your players. See this player's expenses Cost per tournament and per training hour for this player. Their expense entries are in the player file; their income is never shown to you. Last 6 months Not enough recorded yet | alerts  | shots/flow-mobile-b-quick-027-coach-finance-page.jpg
- ok   [mobile] b-quick/coach-notifications: TennisAI Coach 1 Notifications 1 unread notification Mark all read Notification settings All Unread (1) Archived Connection accepted Pat SyntheticM accepted your connection request. Dec 24, 4:54 PM | alerts  | shots/flow-mobile-b-quick-028-coach-notifications.jpg
- ok   [mobile] c-stats/player-opens-stats: TennisAI Player 2 Matches Stats Tournaments Statistics Computed from the 3 matches you logged. Log match Your record Matches won 2 of 3 from 3 matches Sets won 2 of 3 from 3 matches Games won 17 of 31 from 3 matches Last results, newest first W L W No tie-break or deciding set so far. What went wron | alerts  | shots/flow-mobile-c-stats-029-player-opens-stats.jpg
- ok   [mobile] c-stats/player-opens-matches: TennisAI Player 2 Matches Stats Tournaments Matches 3 matches logged — your statistics are computed from these. Log match Riley Rival3 WIN 7-5 Dec 24, 2026 · Hard · Outdoor · Best of 3 Riley Rival2 LOSS 4-6 Dec 24, 2026 · Hard · Outdoor · Best of 3 Riley Rival1 WIN 6-3 Dec 24, 2026 · Hard · Outdoor  | alerts  | shots/flow-mobile-c-stats-030-player-opens-matches.jpg
- ok   [mobile] d-team/coach-creates-team: team created | alerts  | shots/flow-mobile-d-team-031-coach-creates-team.jpg
- ok   [mobile] d-team/coach-opens-team-and-adds-player: TennisAI Coach 1 Players Teams Back to all teams Synthetic Squad Add players Schedule Calendar Team sessions, 28 days None recorded Turned up Not marked Matches, 28 days 2 won, 1 lost Nothing logged for a week Nobody Players The last 28 days. Sessions are the ones you ran. Pat SyntheticM Last logged | alerts  | shots/flow-mobile-d-team-032-coach-opens-team-and-adds-player.jpg
- ok   [mobile] e-academy/coach-creates-academy: TennisAI Coach 1 Academy Who belongs, and who coaches whom. Overview Members Structure Synthetic Academy mobile Academy admin Leave Members Structure | alerts  | shots/flow-mobile-e-academy-033-coach-creates-academy.jpg
- ok   [mobile] e-academy/coach-invites-player: TennisAI Coach 1 Academy members Synthetic Academy mobile Overview Members Structure Invite someone Only your own active connections. They join when they accept. You have no connection left to invite. Connect with someone new Members and invitations Casey SyntheticM Academy admin · TAI-C-1I184A Only | alerts  | shots/flow-mobile-e-academy-034-coach-invites-player.jpg
- ok   [mobile] e-academy/player-accepts-invitation: TennisAI Player 3 Academy Who belongs, and who coaches whom. Synthetic Academy mobile Player Leave RUN BY Casey SyntheticM | alerts  | shots/flow-mobile-e-academy-035-player-accepts-invitation.jpg
- ok   [mobile] e-academy/coach-assigns-himself: coach options: Casey SyntheticM :: TennisAI Coach 1 Academy structure Synthetic Academy mobile Overview Members Structure An assigned coach can see that player's record. A player can have at most three coaches, counting direct connections. No academy coach (0) Every player has an academy coach. Coac | alerts  | shots/flow-mobile-e-academy-036-coach-assigns-himself.jpg
- ok   [mobile] f-parent/parent-finds-child-by-id: request sent | alerts  | shots/flow-mobile-f-parent-037-parent-finds-child-by-id.jpg
- ok   [mobile] f-parent/player-approves-parent: TennisAI Player 5 Connections & Requests Approve or reject connection requests from coaches and fans. New Request YOUR ID TAI-P-17SK1E Copy ID Give this to your coach or parent so they can send you a connection request. 0 Incoming 0 Sent 2 Active 0 Revoked Incoming Sent Active Revoked Incoming Reque | alerts  | shots/flow-mobile-f-parent-038-player-approves-parent.jpg
- ok   [mobile] f-parent/parent-opens-child-page: dashboard: TennisAI Parent 1 Welcome, Morgan Viewing connected player's progress. Read-only You have read-only access. You can view but not edit any data. CONNECTED PLAYERS 1 PENDING REQUESTS 0 UPCOMING EVENTS 0 UNREAD NOTIFICATIONS 1 Connected Players Read-only 1 player you follow Manage PS Pat Syn | alerts  | shots/flow-mobile-f-parent-039-parent-opens-child-page.jpg
- ok   [mobile] f-parent/parent-after-link-calendar: TennisAI Parent 1 Calendar Read-only You have read-only access. You can view but not edit any data. Agenda day Filters December 2026 Today 24 ThursdayDec 1 event Training with Pat SyntheticM 14:54 | alerts  | shots/flow-mobile-f-parent-040-parent-after-link-calendar.jpg
- ok   [mobile] f-parent/parent-after-link-finance: TennisAI Parent 1 Loading… | alerts  | shots/flow-mobile-f-parent-041-parent-after-link-finance.jpg
- ok   [mobile] f-parent/parent-after-link-tournaments: TennisAI Parent 1 Tournaments Read-only Read-only view of connected player tournaments. Player View Browse All Map You have read-only access. You can view but not edit any data. All Surfaces All Categories All Countries All Players All Statuses Refresh tournaments Each chip names the feed that liste | alerts  | shots/flow-mobile-f-parent-042-parent-after-link-tournaments.jpg
- ok   [mobile] f-parent/parent-after-link-connections: TennisAI Parent 1 Connections & Requests Request access to follow a player's progress. New Request YOUR ID TAI-F-1FG9G4 Copy ID Give this to your child so they can send you a connection request. 0 Incoming 0 Sent 1 Active 0 Revoked Incoming Sent Active Revoked Incoming Requests 0 pending No incoming | alerts  | shots/flow-mobile-f-parent-043-parent-after-link-connections.jpg
- ok   [mobile] f-parent/parent-after-link-notifications: TennisAI Parent 1 Notifications 1 unread notification Mark all read Notification settings All Unread (1) Archived Connection accepted Pat SyntheticM accepted your connection request. Dec 24, 4:55 PM | alerts  | shots/flow-mobile-f-parent-044-parent-after-link-notifications.jpg
- ok   [mobile] g-forgot/request-reset: T Tennis AI EN Reset isn't available yet This server cannot send email, so it can't send a reset link. Your coach can't reset your password in the app either. Whoever runs this TennisAI server can make you a reset link: ask your coach to contact them. Back to login | alerts  | shots/flow-mobile-g-forgot-045-request-reset.jpg

## Distinct console messages
- (admin desktop System Alerts) UNCAUGHT TypeError: Cannot read properties of undefined (reading '_leaflet_pos')
- (new-coach mobile coach-quick-log-training) Failed to load resource: the server responded with a status of 404 (Not Found)
- (new-parent mobile parent-after-link-finance) Failed to load resource: the server responded with a status of 403 (Forbidden)

## New routes: who gets what
- player GET /players/p1/focus -> 200 
- player GET /players/p1/briefing -> 403 You do not have permission to perform this action
- player GET /players/p1/match-facts -> 200 
- player POST /players/p1/briefing/writeup -> 403 You do not have permission to perform this action
- coach GET /players/p1/focus -> 403 Only the player can see this
- coach GET /players/p1/briefing -> 200 
- coach GET /players/p1/match-facts -> 200 
- coach POST /players/p1/briefing/writeup -> 503 AI write-ups are not switched on for this server.
- parent GET /players/p1/focus -> 403 Only the player can see this
- parent GET /players/p1/briefing -> 403 You do not have permission to perform this action
- parent GET /players/p1/match-facts -> 403 Only the player and their coach can do this
- parent POST /players/p1/briefing/writeup -> 403 Parent accounts are read-only
- admin GET /players/p1/focus -> 403 Only the player can see this
- admin GET /players/p1/briefing -> 403 You do not have permission to perform this action
- admin GET /players/p1/match-facts -> 403 Only the player and their coach can do this
- admin POST /players/p1/briefing/writeup -> 403 You do not have permission to perform this action
- signed-out GET /players/p1/focus -> 401 Not authenticated
- signed-out GET /players/p1/briefing -> 401 Not authenticated
- signed-out GET /players/p1/match-facts -> 401 Not authenticated

## Scenario checks: 183, 1 failed
- PASS [C3] stats API record for 1 matches matches hand count
- PASS [C3] stats page 1 matches mobile: counts on screen
- PASS [R] stats page 1 matches mobile: no overflow, console errors, raw keys or NaN
- PASS [C3] stats page 1 matches desktop: counts on screen
- PASS [R] stats page 1 matches desktop: no overflow, console errors, raw keys or NaN
- PASS [C3] stats API record for 3 matches matches hand count
- PASS [C3] stats page 3 matches mobile: counts on screen
- PASS [R] stats page 3 matches mobile: no overflow, console errors, raw keys or NaN
- PASS [C3] stats page 3 matches desktop: counts on screen
- PASS [R] stats page 3 matches desktop: no overflow, console errors, raw keys or NaN
- PASS [C3] stats API record for 8 matches matches hand count
- PASS [C3] stats page 8 matches mobile: counts on screen
- PASS [R] stats page 8 matches mobile: no overflow, console errors, raw keys or NaN
- PASS [C3] stats page 8 matches desktop: counts on screen
- PASS [R] stats page 8 matches desktop: no overflow, console errors, raw keys or NaN
- PASS [NEW] focus route: repeated serve issue 3 of 4 losses, from the real database
- PASS [NEW] focus totals match the hand count (8 matches, 3 won, 4 lost)
- PASS [NEW] coach briefing: same finding, writeup null without a provider key
- PASS [NEW] match-facts figures equal the stats endpoint; no names or free text
- PASS [NEW] briefing for a player with nothing logged says too little data
- PASS [NEW] parent GET focus -> 403
- PASS [NEW] parent GET briefing -> 403
- PASS [NEW] parent GET match-facts -> 403
- PASS [NEW] linked coach GET focus -> 403
- PASS [NEW] unlinked coach GET briefing -> 403
- PASS [NEW] unlinked coach GET match-facts -> 403
- PASS [NEW] player GET briefing -> 403
- PASS [NEW] linked coach POST briefing/writeup -> 503
- PASS [NEW] player dashboard mobile: What to work on card shows the finding
- PASS [NEW] coach player file mobile: briefing shows finding and says AI is off
- PASS [NEW] coach player file mobile: no write-up button while off
- PASS [R] coach player file mobile: no horizontal overflow
- PASS [NEW] player dashboard desktop: What to work on card shows the finding
- PASS [NEW] coach player file desktop: briefing shows finding and says AI is off
- PASS [NEW] coach player file desktop: no write-up button while off
- PASS [R] coach player file desktop: no horizontal overflow
- PASS [B4] dashboard finance card EUR47 mobile
- PASS [B4] dashboard finance card mixed mobile
- PASS [B4] dashboard finance card last-year-only mobile
- PASS [B4] parent dashboard shows the child's two currencies mobile
- PASS [B4] dashboard finance card EUR47 desktop
- PASS [B4] dashboard finance card mixed desktop
- PASS [B4] dashboard finance card last-year-only desktop
- PASS [B4] parent dashboard shows the child's two currencies desktop
- PASS [B4] demo player card names every currency it holds
- PASS [C7] parent Finance before access mobile: says what to ask, no dead-end select prompt
- PASS [C7] parent dashboard before access mobile: says what to ask
- PASS [B5] player with no expenses sees the Access tab mobile
- PASS [B5] Grant pressed with no expenses creates the grant mobile
- PASS [B5] parent can then open the ledger mobile
- PASS [C7] parent Finance before access desktop: says what to ask, no dead-end select prompt
- PASS [C7] parent dashboard before access desktop: says what to ask
- PASS [B5] player with no expenses sees the Access tab desktop
- PASS [B5] Grant pressed with no expenses creates the grant desktop
- PASS [B5] parent can then open the ledger desktop
- PASS [B3] 13-year-old signup form mobile: refusal shown up front, submit disabled, no guardian fields
- PASS [B3] 13-year-old signup API mobile: 503 and says nothing was saved
- PASS [B3] 13-year-old mobile: no row in the database
- PASS [B3] 13-year-old sign-in attempt mobile: no claim that mail was sent
- PASS [C9] signup success heading mobile does not say "Check your email"
- PASS [C10] forgot password with no mail mobile
- PASS [B3] 13-year-old signup form desktop: refusal shown up front, submit disabled, no guardian fields
- PASS [B3] 13-year-old signup API desktop: 503 and says nothing was saved
- PASS [B3] 13-year-old desktop: no row in the database
- PASS [B3] 13-year-old sign-in attempt desktop: no claim that mail was sent
- PASS [C9] signup success heading desktop does not say "Check your email"
- PASS [C10] forgot password with no mail desktop
- PASS [B3] locked child, link never-sent: sign-in message is true
- PASS [B3] locked child, link expired: sign-in message is true
- PASS [C1] coach Trainings mobile opens where the session is
- PASS [C4] coach Connections mobile shows own ID and Copy copies it
- PASS [C1] player Trainings mobile opens where the session is
- PASS [C4] player Connections mobile shows own ID and Copy copies it
- PASS [C11] player with two coaches can send to the second mobile
- PASS [C1] coach Trainings desktop opens where the session is
- PASS [C4] coach Connections desktop shows own ID and Copy copies it
- PASS [C1] player Trainings desktop opens where the session is
- PASS [C4] player Connections desktop shows own ID and Copy copies it
- PASS [C11] player with two coaches can send to the second desktop
- PASS [C2] desktop match form fills the result from a finished score and stores it
- PASS [NEW] aces/double-fault steppers: 4 up 1 down = 3 aces, one minus = 0 double faults
- PASS [B2] session check answering 429 (mobile): kept, explained, recovers
- PASS [B2] session check answering 500 (mobile): kept, explained, recovers
- PASS [B2] session check answering offline (mobile): kept, explained, recovers
- PASS [B2] session check answering 401 (mobile) signs out
- PASS [B2] session check answering 429 (desktop): kept, explained, recovers
- PASS [B2] session check answering 500 (desktop): kept, explained, recovers
- PASS [B2] session check answering offline (desktop): kept, explained, recovers
- PASS [B2] session check answering 401 (desktop) signs out
- PASS [SEC] control mobile: coach had data on screen and a stored draft
- PASS [SEC] mobile: sign-out is immediate even if the server never answers, drafts and token gone
- PASS [SEC] mobile: player on the same tab never sees anything of the coach's
- PASS [SEC] control desktop: coach had data on screen and a stored draft
- PASS [SEC] desktop: sign-out is immediate even if the server never answers, drafts and token gone
- PASS [SEC] desktop: player on the same tab never sees anything of the coach's
- PASS [SEC] profile email change still works with no mail, and the new address signs in
- PASS [SEC] AI status reports itself off
- PASS [R] / phone: renders, no overflow, no console errors, no raw keys
- PASS [NEW] / phone: ball animates and page stays responsive
- PASS [R] / phone: every control can be clicked
- PASS [R] landing phone: every in-page anchor has a target
- PASS [R] /login phone: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /login phone: ball animates and page stays responsive
- PASS [R] /login phone: every control can be clicked
- PASS [R] /signup phone: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /signup phone: ball animates and page stays responsive
- PASS [R] /signup phone: every control can be clicked
- PASS [R] /forgot-password phone: renders, no overflow, no console errors, no raw keys
- PASS [R] /reset-password phone: renders, no overflow, no console errors, no raw keys
- PASS [R] /verify-email phone: renders, no overflow, no console errors, no raw keys
- PASS [R] /guardian-consent phone: renders, no overflow, no console errors, no raw keys
- PASS [R] /privacy phone: renders, no overflow, no console errors, no raw keys
- PASS [R] /terms phone: renders, no overflow, no console errors, no raw keys
- PASS [R] /status phone: renders, no overflow, no console errors, no raw keys
- PASS [R] /nope phone: renders, no overflow, no console errors, no raw keys
- PASS [R] / phone in Spanish: no overflow or raw keys
- PASS [R] /login phone in Spanish: no overflow or raw keys
- PASS [R] /signup phone in Spanish: no overflow or raw keys
- PASS [R] / small: renders, no overflow, no console errors, no raw keys
- PASS [NEW] / small: ball animates and page stays responsive
- PASS [R] / small: every control can be clicked
- PASS [R] landing small: every in-page anchor has a target
- PASS [R] /login small: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /login small: ball animates and page stays responsive
- PASS [R] /login small: every control can be clicked
- PASS [R] /signup small: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /signup small: ball animates and page stays responsive
- PASS [R] /signup small: every control can be clicked
- PASS [R] /forgot-password small: renders, no overflow, no console errors, no raw keys
- PASS [R] /reset-password small: renders, no overflow, no console errors, no raw keys
- PASS [R] /verify-email small: renders, no overflow, no console errors, no raw keys
- PASS [R] /guardian-consent small: renders, no overflow, no console errors, no raw keys
- PASS [R] /privacy small: renders, no overflow, no console errors, no raw keys
- PASS [R] /terms small: renders, no overflow, no console errors, no raw keys
- PASS [R] /status small: renders, no overflow, no console errors, no raw keys
- PASS [R] /nope small: renders, no overflow, no console errors, no raw keys
- FAIL [R] / small in Spanish: no overflow or raw keys :: {"overflowX":5,"raw":[],"shot":"shots/public-es-small-landing.jpg"}
- PASS [R] /login small in Spanish: no overflow or raw keys
- PASS [R] /signup small in Spanish: no overflow or raw keys
- PASS [R] / landscape: renders, no overflow, no console errors, no raw keys
- PASS [NEW] / landscape: ball animates and page stays responsive
- PASS [R] / landscape: every control can be clicked
- PASS [R] landing landscape: every in-page anchor has a target
- PASS [R] /login landscape: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /login landscape: ball animates and page stays responsive
- PASS [R] /login landscape: every control can be clicked
- PASS [R] /signup landscape: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /signup landscape: ball animates and page stays responsive
- PASS [R] /signup landscape: every control can be clicked
- PASS [R] /forgot-password landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] /reset-password landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] /verify-email landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] /guardian-consent landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] /privacy landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] /terms landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] /status landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] /nope landscape: renders, no overflow, no console errors, no raw keys
- PASS [R] / landscape in Spanish: no overflow or raw keys
- PASS [R] /login landscape in Spanish: no overflow or raw keys
- PASS [R] /signup landscape in Spanish: no overflow or raw keys
- PASS [R] / desktop: renders, no overflow, no console errors, no raw keys
- PASS [NEW] / desktop: ball animates and page stays responsive
- PASS [R] / desktop: every control can be clicked
- PASS [R] landing desktop: every in-page anchor has a target
- PASS [R] /login desktop: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /login desktop: ball animates and page stays responsive
- PASS [R] /login desktop: every control can be clicked
- PASS [R] /signup desktop: renders, no overflow, no console errors, no raw keys
- PASS [NEW] /signup desktop: ball animates and page stays responsive
- PASS [R] /signup desktop: every control can be clicked
- PASS [R] /forgot-password desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] /reset-password desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] /verify-email desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] /guardian-consent desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] /privacy desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] /terms desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] /status desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] /nope desktop: renders, no overflow, no console errors, no raw keys
- PASS [R] / desktop in Spanish: no overflow or raw keys
- PASS [R] /login desktop in Spanish: no overflow or raw keys
- PASS [R] /signup desktop in Spanish: no overflow or raw keys
- PASS [NEW] / with reduced motion: ball stands still
- PASS [NEW] /login with reduced motion: ball stands still

## Direct routes: 272 visits
- player mobile /dashboard/coach: error:Access denied
- player mobile /dashboard/observer: error:Access denied
- player mobile /dashboard/admin: error:Access denied
- player mobile /child: error:Access denied
- player mobile /players: error:Access denied
- player mobile /players/p1: error:Access denied
- player mobile /teams: error:Access denied
- player mobile /teams/:team: error:Access denied
- player mobile /session-builder: error:Access denied
- player mobile /academy/members: error:Access denied
- player mobile /academy/structure: error:Access denied
- player mobile /academy/assignments: error:Access denied
- player mobile /admin/users: error:Access denied
- player mobile /admin/relationships: error:Access denied
- player mobile /admin/alerts: error:Access denied
- player mobile /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page
- coach mobile /dashboard: 4xx:404 /api/players/p1/photo; console:Failed to load resource: the server responded with a status of 404 (Not Found)
- coach mobile /dashboard/player: error:Access denied
- coach mobile /dashboard/coach: 4xx:404 /api/players/p1/photo; console:Failed to load resource: the server responded with a status of 404 (Not Found)
- coach mobile /dashboard/observer: error:Access denied
- coach mobile /dashboard/admin: error:Access denied
- coach mobile /child: error:Access denied
- coach mobile /stats: error:Access denied
- coach mobile /matches: error:Access denied
- coach mobile /equipment: error:Access denied
- coach mobile /admin/alerts: error:Access denied
- coach mobile /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page
- parent mobile /dashboard: 4xx:403 /api/players/p1/finance/summary; console:Failed to load resource: the server responded with a status of 403 (Forbidden)
- parent mobile /dashboard/player: error:Access denied
- parent mobile /dashboard/coach: error:Access denied
- parent mobile /dashboard/observer: 4xx:403 /api/players/p1/finance/summary; console:Failed to load resource: the server responded with a status of 403 (Forbidden)
- parent mobile /dashboard/admin: error:Access denied
- parent mobile /stats: error:Access denied
- parent mobile /matches: error:Access denied
- parent mobile /equipment: error:Access denied
- parent mobile /players: error:Access denied
- parent mobile /players/p1: error:Access denied
- parent mobile /teams: error:Access denied
- parent mobile /teams/:team: error:Access denied
- parent mobile /trainings: error:Access denied
- parent mobile /session-builder: error:Access denied
- parent mobile /training-plans: error:Access denied
- parent mobile /training-requests: error:Access denied
- parent mobile /academy: error:Access denied
- parent mobile /academy/members: error:Access denied
- parent mobile /academy/structure: error:Access denied
- parent mobile /academy/assignments: error:Access denied
- parent mobile /admin: error:Access denied
- parent mobile /admin/users: error:Access denied
- parent mobile /admin/relationships: error:Access denied
- parent mobile /admin/alerts: error:Access denied
- parent mobile /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page
- admin mobile /dashboard/player: error:Access denied
- admin mobile /dashboard/coach: error:Access denied
- admin mobile /dashboard/observer: error:Access denied
- admin mobile /calendar: error:Access denied
- admin mobile /child: error:Access denied
- admin mobile /stats: error:Access denied
- admin mobile /matches: error:Access denied
- admin mobile /equipment: error:Access denied
- admin mobile /finance: error:Access denied
- admin mobile /players: error:Access denied
- admin mobile /players/p1: error:Access denied
- admin mobile /teams: error:Access denied
- admin mobile /teams/:team: error:Access denied
- admin mobile /trainings: error:Access denied
- admin mobile /session-builder: error:Access denied
- admin mobile /training-plans: error:Access denied
- admin mobile /training-requests: error:Access denied
- admin mobile /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page
- player desktop /dashboard/coach: error:Access denied
- player desktop /dashboard/observer: error:Access denied
- player desktop /dashboard/admin: error:Access denied
- player desktop /child: error:Access denied
- player desktop /players: error:Access denied
- player desktop /players/p1: error:Access denied
- player desktop /teams: error:Access denied
- player desktop /teams/:team: error:Access denied
- player desktop /session-builder: error:Access denied
- player desktop /academy/members: error:Access denied
- player desktop /academy/structure: error:Access denied
- player desktop /academy/assignments: error:Access denied
- player desktop /admin/users: error:Access denied
- player desktop /admin/relationships: error:Access denied
- player desktop /admin/alerts: error:Access denied
- player desktop /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page
- coach desktop /dashboard: 4xx:404 /api/players/p1/photo; console:Failed to load resource: the server responded with a status of 404 (Not Found)
- coach desktop /dashboard/player: error:Access denied
- coach desktop /dashboard/coach: 4xx:404 /api/players/p1/photo; console:Failed to load resource: the server responded with a status of 404 (Not Found)
- coach desktop /dashboard/observer: error:Access denied
- coach desktop /dashboard/admin: error:Access denied
- coach desktop /child: error:Access denied
- coach desktop /stats: error:Access denied
- coach desktop /matches: error:Access denied
- coach desktop /equipment: error:Access denied
- coach desktop /admin/alerts: error:Access denied
- coach desktop /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page
- parent desktop /dashboard: 4xx:403 /api/players/p1/finance/summary; console:Failed to load resource: the server responded with a status of 403 (Forbidden)
- parent desktop /dashboard/player: error:Access denied
- parent desktop /dashboard/coach: error:Access denied
- parent desktop /dashboard/observer: 4xx:403 /api/players/p1/finance/summary; console:Failed to load resource: the server responded with a status of 403 (Forbidden)
- parent desktop /dashboard/admin: error:Access denied
- parent desktop /stats: error:Access denied
- parent desktop /matches: error:Access denied
- parent desktop /equipment: error:Access denied
- parent desktop /players: error:Access denied
- parent desktop /players/p1: error:Access denied
- parent desktop /teams: error:Access denied
- parent desktop /teams/:team: error:Access denied
- parent desktop /trainings: error:Access denied
- parent desktop /session-builder: error:Access denied
- parent desktop /training-plans: error:Access denied
- parent desktop /training-requests: error:Access denied
- parent desktop /academy: error:Access denied
- parent desktop /academy/members: error:Access denied
- parent desktop /academy/structure: error:Access denied
- parent desktop /academy/assignments: error:Access denied
- parent desktop /admin: error:Access denied
- parent desktop /admin/users: error:Access denied
- parent desktop /admin/relationships: error:Access denied
- parent desktop /admin/alerts: error:Access denied
- parent desktop /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page
- admin desktop /dashboard/player: error:Access denied
- admin desktop /dashboard/coach: error:Access denied
- admin desktop /dashboard/observer: error:Access denied
- admin desktop /calendar: error:Access denied
- admin desktop /child: error:Access denied
- admin desktop /stats: error:Access denied
- admin desktop /matches: error:Access denied
- admin desktop /equipment: error:Access denied
- admin desktop /finance: error:Access denied
- admin desktop /players: error:Access denied
- admin desktop /players/p1: error:Access denied
- admin desktop /teams: error:Access denied
- admin desktop /teams/:team: error:Access denied
- admin desktop /trainings: error:Access denied
- admin desktop /session-builder: error:Access denied
- admin desktop /training-plans: error:Access denied
- admin desktop /training-requests: error:Access denied
- admin desktop /no-such-page: console:404 Error: User attempted to access non-existent route: /no-such-page

## Menus, strips and reachability
- new-player desktop: Dashboard[sidebar], Notifications 5[sidebar], Matches[sidebar], Stats[sidebar], Tournaments[sidebar], Trainings[sidebar], Training plans[sidebar], Training requests[sidebar], Calendar[sidebar], Equipment[sidebar], Finance[sidebar], Connections[sidebar], Academy[sidebar] | groups: MATCHES/TRAINING/SEASON/PEOPLE
- new-coach desktop: Dashboard[sidebar], Notifications 3[sidebar], Players[sidebar], Teams[sidebar], Connections[sidebar], Academy[sidebar], Trainings 1[sidebar], Session Builder[sidebar], Training plans[sidebar], Training requests[sidebar], Calendar[sidebar], Tournaments[sidebar], Finance[sidebar] | groups: PLAYERS/TRAINING/SEASON
- new-parent desktop: Dashboard[sidebar], Notifications 1[sidebar], My child[sidebar], Connections[sidebar], Calendar[sidebar], Tournaments[sidebar], Finance[sidebar] | groups: FAMILY/SEASON
- new-player phone: Log button true; strips [{"on":"/trainings","siblings":["/trainings","/training-plans","/training-requests"]},{"on":"/matches","siblings":["/matches","/stats","/tournaments"]},{"on":"/stats","siblings":["/matches","/stats","/tournaments"]},{"on":"/tournaments","siblings":["/matches","/stats","/tournaments"]},{"on":"/training-plans","siblings":["/trainings","/training-plans","/training-requests"]},{"on":"/training-requests","siblings":["/trainings","/training-plans","/training-requests"]}]; More scrolls {"scrolls":false,"height":667,"full":667}
- new-player mobile: Home[tab], Training[tab], Matches[tab], Gear[tab], Notifications 5[more], Stats[more], Tournaments[more], Training plans[more], Training requests[more], Calendar[more], Finance[more], Connections[more], Academy[more], My Profile[more], Notification settings[more] | groups: MATCHES/TRAINING/SEASON/PEOPLE/ACCOUNT
- new-coach phone: Log button true; strips [{"on":"/players","siblings":["/players","/teams"]},{"on":"/trainings","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]},{"on":"/teams","siblings":["/players","/teams"]},{"on":"/session-builder","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]},{"on":"/training-plans","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]},{"on":"/training-requests","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]}]; More scrolls {"scrolls":false,"height":697,"full":697}
- new-coach mobile: Home[tab], Players[tab], Training 1[tab], Calendar[tab], Notifications 3[more], Teams[more], Connections[more], Academy[more], Session Builder[more], Training plans[more], Training requests[more], Tournaments[more], Finance[more], My Profile[more], Notification settings[more] | groups: PLAYERS/TRAINING/SEASON/ACCOUNT
- new-parent phone: Log button false; strips []; More scrolls {"scrolls":false,"height":503,"full":503}
- new-parent mobile: Home[tab], My child[tab], Calendar[tab], Events[tab], Notifications 1[more], Connections[more], Finance[more], My Profile[more], Notification settings[more] | groups: FAMILY/SEASON/ACCOUNT
- player phone: Log button true; strips [{"on":"/trainings","siblings":["/trainings","/training-plans","/training-requests"]},{"on":"/matches","siblings":["/matches","/stats","/tournaments"]},{"on":"/stats","siblings":["/matches","/stats","/tournaments"]},{"on":"/tournaments","siblings":["/matches","/stats","/tournaments"]},{"on":"/training-plans","siblings":["/trainings","/training-plans","/training-requests"]},{"on":"/training-requests","siblings":["/trainings","/training-plans","/training-requests"]}]; More scrolls {"scrolls":false,"height":667,"full":667}
- player mobile: Home[tab], Training[tab], Matches[tab], Gear[tab], Notifications 1[more], Stats[more], Tournaments[more], Training plans[more], Training requests[more], Calendar[more], Finance[more], Connections[more], Academy[more], My Profile[more], Notification settings[more] | groups: MATCHES/TRAINING/SEASON/PEOPLE/ACCOUNT
- coach phone: Log button true; strips [{"on":"/players","siblings":["/players","/teams"]},{"on":"/trainings","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]},{"on":"/teams","siblings":["/players","/teams"]},{"on":"/session-builder","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]},{"on":"/training-plans","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]},{"on":"/training-requests","siblings":["/trainings","/session-builder","/training-plans","/training-requests"]}]; More scrolls {"scrolls":false,"height":697,"full":697}
- coach mobile: Home[tab], Players[tab], Training[tab], Calendar[tab], Notifications[more], Teams[more], Connections[more], Academy[more], Session Builder[more], Training plans[more], Training requests[more], Tournaments[more], Finance[more], My Profile[more], Notification settings[more] | groups: PLAYERS/TRAINING/SEASON/ACCOUNT
- parent phone: Log button false; strips []; More scrolls {"scrolls":false,"height":503,"full":503}
- parent mobile: Home[tab], My child[tab], Calendar[tab], Events[tab], Notifications[more], Connections[more], Finance[more], My Profile[more], Notification settings[more] | groups: FAMILY/SEASON/ACCOUNT
- admin phone: Log button false; strips []; More scrolls {"scrolls":false,"height":421,"full":421}
- admin mobile: Home[tab], Academy[tab], Connect[tab], Events[tab], Notifications[more], System Alerts[more], Notification settings[more] | groups: SYSTEM/ACCOUNT
- player desktop: Dashboard[sidebar], Notifications 1[sidebar], Matches[sidebar], Stats[sidebar], Tournaments[sidebar], Trainings[sidebar], Training plans[sidebar], Training requests[sidebar], Calendar[sidebar], Equipment[sidebar], Finance[sidebar], Connections[sidebar], Academy[sidebar] | groups: MATCHES/TRAINING/SEASON/PEOPLE
- coach desktop: Dashboard[sidebar], Notifications[sidebar], Players[sidebar], Teams[sidebar], Connections[sidebar], Academy[sidebar], Trainings[sidebar], Session Builder[sidebar], Training plans[sidebar], Training requests[sidebar], Calendar[sidebar], Tournaments[sidebar], Finance[sidebar] | groups: PLAYERS/TRAINING/SEASON
- parent desktop: Dashboard[sidebar], Notifications[sidebar], My child[sidebar], Connections[sidebar], Calendar[sidebar], Tournaments[sidebar], Finance[sidebar] | groups: FAMILY/SEASON
- admin desktop: Dashboard[sidebar], Notifications[sidebar], Academy[sidebar], Connections[sidebar], Tournaments[sidebar], System Alerts[sidebar] | groups: ACADEMY/SEASON/SYSTEM
- new-player: allowed routes with no menu entry: /dashboard/player, /admin, /no-such-page
- new-coach: allowed routes with no menu entry: /dashboard/coach, /players/p1, /academy/members (in-page link only), /academy/structure (in-page link only), /academy/assignments, /admin, /admin/users, /admin/relationships, /no-such-page
- new-parent: allowed routes with no menu entry: /dashboard/observer, /no-such-page
- player: allowed routes with no menu entry: /dashboard/player, /admin, /no-such-page
- coach: allowed routes with no menu entry: /dashboard/coach, /players/p1 (in-page link only), /academy/members (in-page link only), /academy/structure (in-page link only), /academy/assignments, /admin, /admin/users, /admin/relationships, /no-such-page
- parent: allowed routes with no menu entry: /dashboard/observer, /no-such-page
- admin: allowed routes with no menu entry: /dashboard/admin (in-page link only), /profile, /academy/members, /academy/structure, /academy/assignments, /admin, /admin/users, /admin/relationships, /no-such-page

## Targeted probes
### ok phone dashboard width: player-with-activity
```json
{
  "name": "phone dashboard width: player-with-activity",
  "ok": true,
  "notes": [],
  "viewportWidth": 390,
  "scrollWidth": 390,
  "innerWidth": 390,
  "outermost": [],
  "widest": [
    {
      "scroll": 408,
      "text": "Probecoach Synthetic scheduled \"Probe session\" for Thu 24 Dec, 14:59."
    },
    {
      "scroll": 344,
      "text": "Probeparent Synthetic (observer) wants to connect with you."
    },
    {
      "scroll": 326,
      "text": "Probecoach Synthetic (coach) wants to connect with you."
    }
  ],
  "shot": "shots/probe-dashboard-player-with-activity.jpg"
}
```
### ok phone dashboard width: player-brand-new
```json
{
  "name": "phone dashboard width: player-brand-new",
  "ok": true,
  "notes": [],
  "viewportWidth": 390,
  "scrollWidth": 390,
  "innerWidth": 390,
  "outermost": [],
  "widest": [],
  "shot": "shots/probe-dashboard-player-brand-new.jpg"
}
```
### ok phone dashboard width: parent
```json
{
  "name": "phone dashboard width: parent",
  "ok": true,
  "notes": [],
  "viewportWidth": 390,
  "scrollWidth": 390,
  "innerWidth": 390,
  "outermost": [],
  "widest": [
    {
      "scroll": 327,
      "text": "Probeplayer Synthetic accepted your connection request."
    }
  ],
  "shot": "shots/probe-dashboard-parent.jpg"
}
```
### ok phone dashboard width: coach
```json
{
  "name": "phone dashboard width: coach",
  "ok": true,
  "notes": [],
  "viewportWidth": 390,
  "scrollWidth": 390,
  "innerWidth": 390,
  "outermost": [],
  "widest": [
    {
      "scroll": 147,
      "text": "Probe session"
    }
  ],
  "shot": "shots/probe-dashboard-coach.jpg"
}
```
### ok phone quick actions open: player-brand-new
```json
{
  "name": "phone quick actions open: player-brand-new",
  "ok": true,
  "notes": [
    "Session check-in: real tap worked",
    "Enter a match score: real tap worked"
  ],
  "shot": "shots/probe-quick-actions-player-brand-new.jpg"
}
```
### ok phone quick actions open: player-with-activity
```json
{
  "name": "phone quick actions open: player-with-activity",
  "ok": true,
  "notes": [
    "Session check-in: real tap worked",
    "Enter a match score: real tap worked"
  ],
  "shot": "shots/probe-quick-actions-player-with-activity.jpg"
}
```
### ok four real taps: brand-new
```json
{
  "name": "four real taps: brand-new",
  "ok": true,
  "notes": [
    "Session check-in: real tap worked",
    "Enter a match score: real tap worked",
    "Log a string job: real tap worked",
    "Add an expense: real tap worked"
  ],
  "control": null,
  "layoutWidth": 390,
  "shot": "shots/probe-taps-brand-new.jpg"
}
```
### ok four real taps: with-activity
```json
{
  "name": "four real taps: with-activity",
  "ok": true,
  "notes": [
    "Session check-in: real tap worked",
    "Enter a match score: real tap worked",
    "Log a string job: real tap worked",
    "Add an expense: real tap worked"
  ],
  "control": null,
  "layoutWidth": 390,
  "shot": "shots/probe-taps-with-activity.jpg"
}
```
### ok four real taps: with-activity-old-overflow-forced-back
```json
{
  "name": "four real taps: with-activity-old-overflow-forced-back",
  "ok": true,
  "notes": [
    "CONTROL: tap on Log is blocked, as expected"
  ],
  "control": "min-width forced back to auto",
  "layoutWidth": 517
}
```
### ok quick action: Session check-in
```json
{
  "name": "quick action: Session check-in",
  "ok": true,
  "notes": [
    "Session check-in: real tap worked"
  ],
  "said": "Saved Energy and how it felt. Saved 1 session on your schedule so far this week. First check-in on file. With a second one we can set them side by side. Add more if you want Too easy Too hard Good pace Learned a lot Need more practice Fun session Felt tired Great coaching Too long Too short Want more of this Felt confused Note (optional) Add to check-in Your coach can see this check-in. Done",
  "console": [],
  "failed": [],
  "denied": [],
  "apiCalls": 3,
  "shot": "shots/probe-quick-session-check-in.jpg",
  "dialog": "Saved Energy and how it felt. Saved 1 session on your schedule so far this week. First check-in on file. With a second one we can set them side by side. Add more if you want Too easy Too hard Good pace Learned a lot Need more practice Fun session Felt tired Great coaching Too long Too short Want more of this Felt confused Note (optional) Add to check-in Your coach can see this check-in. Done"
}
```
### ok quick action: Enter a match score
```json
{
  "name": "quick action: Enter a match score",
  "ok": true,
  "notes": [
    "Enter a match score: real tap worked"
  ],
  "said": "Saved Opponent, sets, result. Saved First match on file. With a second result on Hard we can show your record there. What needs work? Optional, up to 3. You and your coach can see these. Serve Return Forehand Backhand Net play Footwork Fitness Mental Tactics Conditions Remember your aces and double faults? Optional. Leave the dash if you did not count. Aces — Double faults — Done",
  "console": [],
  "failed": [],
  "denied": [],
  "apiCalls": 9,
  "shot": "shots/probe-quick-enter-a-match-score.jpg",
  "dialog": "Saved Opponent, sets, result. Saved First match on file. With a second result on Hard we can show your record there. What needs work? Optional, up to 3. You and your coach can see these. Serve Return Forehand Backhand Net play Footwork Fitness Mental Tactics Conditions Remember your aces and double faults? Optional. Leave the dash if you did not count. Aces — Double faults — Done"
}
```
### ok quick action: Log a string job
```json
{
  "name": "quick action: Log a string job",
  "ok": true,
  "notes": [
    "Log a string job: real tap worked"
  ],
  "said": "Saved Racket, string, tension. Saved First string job on file for this racket. At the next one we can show how long this set stayed in. Your coach can see your string jobs. Done",
  "console": [],
  "failed": [],
  "denied": [],
  "apiCalls": 6,
  "shot": "shots/probe-quick-log-a-string-job.jpg",
  "dialog": "Saved Racket, string, tension. Saved First string job on file for this racket. At the next one we can show how long this set stayed in. Your coach can see your string jobs. Done"
}
```
### ok quick action: Add an expense
```json
{
  "name": "quick action: Add an expense",
  "ok": true,
  "notes": [
    "Add an expense: real tap worked"
  ],
  "said": "Saved Amount and what it was for. Saved First expense on file. The next one starts a monthly total. Set a season budget on Finance to see spending against your plan. Your coach can see this expense. Done",
  "console": [],
  "failed": [],
  "denied": [],
  "apiCalls": 4,
  "shot": "shots/probe-quick-add-an-expense.jpg",
  "dialog": "Saved Amount and what it was for. Saved First expense on file. The next one starts a monthly total. Set a season budget on Finance to see spending against your plan. Your coach can see this expense. Done"
}
```
### ok coach player file after quick actions
```json
{
  "name": "coach player file after quick actions",
  "ok": true,
  "notes": [],
  "found": {
    "opponentName": true,
    "expense47": true,
    "tension": true,
    "checkIn": true
  },
  "text": "All players Probeplayer Synthetic Last logged now, Dec 24, 2026 · expense Actions Last session Awful Dec 24 Last match Win 6-3 · Dec 24 Oldest strings Today Spent in 2026 €47 Briefing What to work on, from fixed rules over the logged data. Not enough logged by or about Probeplayer to say anything yet. Last 180 days: 1 won, 0 lost. Rules, not AI. Since your last session Session on Dec 24. Matches logged since: 1 (1 won, 0 lost). Check-in for that session · Awful · energy 4/5 Not being logged Match results: 1 in the last 180 days; three are needed. String hours or finished sets, so no restring date can be worked out. No upcoming tournament entered. Written briefings are not switched on for this server. Everything here works without them. Change over time Sessions you ran, the player's own feedback and their matches. Not enough data yet to compare: nothing is recorded for the 28 days before these. Change over time Last 28 days Sessions with you 1 Turned up Not enough data yet Felt good or great Not enough data yet Average energy Not enough data yet Matches 1 won, 0 lost Over time Month by month, or by quarter when a month has too few matches Matches won Games won Oct – Dec 2026 won 1 of 1 0 of the 3 periods a trend needs are ready. A percentage needs 5 matches with a result in the period. A trend needs 3 such periods. MATCH RESULTS Matches won 1 of 1 from 1 match Sets won 1 of 1 from 1 match Games won 6 of 9 from 1 match Last results, newest first W No tie-break or deciding set so far. OPPONENTS PLAYED Riley Rival Last played Dec 24, 2026 won 1 of 1 BY SURFACE Hard won 1 of 1 Recent sessions Sessions you ran with this player. All sessions Probe session Thu, Dec 24 Awful · energy 4/5 Recent matches Riley Rival Dec 24, 2026 · Hard · Best of 3 6-3 WIN What went wrong most, lately Tags the player and the coach added after matches No tags yet. Open a match and tap what went wrong. You and the player can both add tags. Rackets and strings Probe Racket condition not logged Strung today · hours played not logged 22.5 kg · 50 lb strung Dec 24, 2026 Restring 1 stringing No hours logged on this set · the reminder starts after two finished sets with hours Update hours Rest of the bag No shoes, strings or other gear added yet. Spending Expenses only, read-only. Income is not shown to you. 2026 so far €47.00 Entry fees · €47.00 Entry fees Entry fees · Dec 24, 2026 €47.00",
  "shot": "shots/probe-coach-player-file.jpg"
}
```
### ok session builder: generate and save to the player's plan
```json
{
  "name": "session builder: generate and save to the player's plan",
  "ok": true,
  "notes": [],
  "generatedApiCalls": 0,
  "screen": "Session Builder Set your preferences and generate a structured, best-practice tennis session — with exactly what to do and how to do it. Coach preferences Tune the session, then generate Session goal Technical development Focus areas (1–3) Serve Return Forehand Backhand Net / Volley Movement & Footwork Fitness & Conditioning Tactics & Patterns Mental & Competitive Level Intermediate Intensity Medium Duration 90 min Surface / court Hard Clay Grass Indoor Format Individual Players Generate session Technical development — Serve, Forehand (intermediate) A 90-minute individual technical session on hard for a intermediate player, focused on Serve, Forehand. Structured warm-up → technical → tactical → live-ball → cool-down. Save to plan Add to a training 90 min Medium intensity Hard Individual Serve Forehand Warm-up & activation 11 min Raise heart rate, groove timing and protect against injury before intensity rises. Dynamic movement prep 11 min · physical What: Two lengths of the court each: jog, high knees, heel-flicks, side-shuffles, walking lunges with rotation, then arm circles and wrist mobility. How: Raise heart rate gradually — no sprinting yet. Emphasise range of motion in hips, ",
  "shot": "shots/probe-session-builder.jpg",
  "console": [],
  "failed": [],
  "denied": [],
  "apiCalls": 1,
  "playerPlans": 1
}
```
### ok player opens the saved training plan
```json
{
  "name": "player opens the saved training plan",
  "ok": true,
  "notes": [],
  "screen": "TennisAI Player 3 Trainings Training plans Training requests Training plans Sessions your coach saved for you. Tick each drill off as you complete it. Technical development — Serve, Forehand (intermediate) ASSIGNED TO YOU For You · by Probecoach Synthetic Saved Dec 24, 2026 8 drills 0 of 8 drills done 0%",
  "shot": "shots/probe-player-plan.jpg"
}
```
### ok player requests a training, coach approves
```json
{
  "name": "player requests a training, coach approves",
  "ok": true,
  "notes": [],
  "playerSees": "TennisAI Player 3 Trainings Training plans Training requests Training Requests 1 Request training sessions from your coach. Request Training All Pending (1) Approved Rescheduled Declined PS Individual Training Pending 2026-12-29 10:00 – 11:00 Probecoach Synthetic",
  "coachSees": "Training Requests Review and respond to player training requests. All Pending Approved Rescheduled Declined PS Probeplayer Synthetic Approved 2026-12-29 10:00 – 11:00",
  "shot": "shots/probe-request-approved.jpg",
  "coachCalendar": "Calendar Manage your schedule and connected player events. 2 events Export this month Add Event Month Week Day December 2026 Today Types All players Players: Probeplayer Synthetic December 2026 M T W T F S S 30 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 1 2 3 Today UPCOMING Training: Probeplayer Synthetic Tue 29 Dec · 10:00 AM EVENT TYPES Training 2 Tournament 0 Match 0 Travel 0 Recovery 0 TOURNAMENT CALENDARS ITF 0 ITF Junior 0 WTA 0 ATP 0 UTR 1684 USTA 0 Showing only your own sessions. Pick a calendar to add tournaments. STATUS Confirmed — solid Tentative / Requested — dashed outline Completed — dimmed Cancelled — dashed & struck through Tournaments are coloured by federation; the left bar & dot show the player/team. MON TUE WED THU FRI SAT SUN 30 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 Probeplayer: Probe session 25 26 27 28 29 Probeplayer: Training: Probeplayer Synthetic 30 31 1 2 3"
}
```
### ok player finds a second coach by ID
```json
{
  "name": "player finds a second coach by ID",
  "ok": true,
  "notes": [
    "lower-case ID accepted"
  ]
}
```
### ok coach creates a training on the Trainings page
```json
{
  "name": "coach creates a training on the Trainings page",
  "ok": true,
  "notes": [],
  "console": [],
  "failed": [],
  "denied": [],
  "apiCalls": 3,
  "screen": "Trainings Create and manage training sessions for your connected players. Create Training All Players All Types Upcoming Past All Probe session Individual Training Unreviewed No register 😫 Dec 24, 2:59 PM – 3:59 PM Probeplayer UI made session Individual Training Medium Unreviewed No register Dec 23, 10:00 AM – 11:00 AM Probeplayer",
  "shot": "shots/probe-training-created.jpg"
}
```
### ok coach opens the past session and takes the register
```json
{
  "name": "coach opens the past session and takes the register",
  "ok": true,
  "notes": [],
  "detail": "Training Detail UI made session Individual Training Medium Wednesday, Dec 23 · 10:00 AM – 11:00 AM Probeplayer Synthetic Session plan No plan was written for this session. Attendance Register not taken Nobody has been marked yet. Tap a state for each player — it saves as you go. Probeplayer Synthetic Not marked Present Late Excused Absent Session Summary Analyze Generate a structured performance summary of this session. Review Session Edit Duplicate Cancel session Close",
  "shot": "shots/probe-session-detail.jpg",
  "console": [
    "Warning: Missing `Description` or `aria-describedby={undefined}` for {DialogContent}."
  ],
  "failed": [],
  "denied": [],
  "apiCalls": 2,
  "after": "Training Detail UI made session Individual Training Medium Wednesday, Dec 23 · 10:00 AM – 11:00 AM Probeplayer Synthetic Session plan No plan was written for this session. Attendance Probeplayer Synthetic Present Present Late Excused Absent Session Summary Analyze Generate a structured performance summary of this session. Review Session Edit Duplicate Cancel session Close",
  "stored": "[{\"playerId\":\"cmy1t4g460001y9vrql4a08sq\",\"status\":\"present\",\"markedAt\":\"2026-12-24T17:01:57.324Z\",\"markedBy\":\"cmy1t4fl20000y9vri0pajkhp\"}]"
}
```
### ok coach adds a calendar event
```json
{
  "name": "coach adds a calendar event",
  "ok": true,
  "notes": [],
  "form": "New Event Title Type Training Status Confirmed Assign to Player My Schedule Start End Location Description Recurrence Frequency None (single event) Coach Notes (private) Cancel Add Event Close",
  "submitDisabled": false,
  "console": [
    "Warning: Missing `Description` or `aria-describedby={undefined}` for {DialogContent}."
  ],
  "failed": [],
  "denied": [],
  "apiCalls": 2,
  "screen": "Calendar Manage your schedule and connected player events. 4 events Export this month Add Event Month Week Day December 2026 Today Types All players Players: Probeplayer Synthetic December 2026 M T W T F S S 30 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 1 2 3 Today UPCOMING UI event Sat 26 Dec · 10:00 AM Training: Probeplayer Synthetic Tue 29 Dec · 10:00 AM EVENT TYPES Training 4 Tournament 0 Match 0 Travel 0 Recovery 0 TOURNAMENT CALENDARS ITF 0 ITF Junior 0 WTA 0 ATP 0 UTR 1684 USTA 0 Showing only your own sessions. Pick a calendar to add tournaments. STATUS Confirmed — solid Tentative / Requested — dashed outline Completed — dimmed Cancelled — dashed & struck through Tournaments are coloured by federation; the left bar & dot show the player/team. MON TUE WED THU FRI SAT SUN 30 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 Probeplayer: UI made session 24 Probeplayer: Probe session 25 26 UI event 27 28 29 Probeplayer: Training: Probeplayer Synthetic 30 31 1 2 3"
}
```
### ok player adds a tournament from its page
```json
{
  "name": "player adds a tournament from its page",
  "ok": true,
  "notes": [],
  "form": "Add to the calendar UTR WOMEN’S TOUR 2500 · Givat HaShlosha, Israel 3 Jan – 7 Jan 2027 Entries close in 6 days Entry deadline Dec 29, 2026 Status Registered — Entry is in Cancel Add to calendar Close",
  "console": [],
  "failed": [],
  "denied": [],
  "apiCalls": 2,
  "screen": "TennisAI Player 6 Matches Stats Tournaments All tournaments UTR UTR 1-16 via UTR · checked 8 minutes ago UTR WOMEN’S TOUR 2500 Givat HaShlosha, Israel Add to my calendar Entries close in 6 days Sunday, January 3 – Thursday, January 7, 2027 · entries close Dec 29 Playing conditions SURFACE Not available INDOOR / OUTDOOR Outdoor ALTITUDE 32 m (from map coordinates) OFFICIAL BALL Not recorded WEATHER Live forecast 18.8°C (9.1–21.1°C) 53% humidity A forecast for January 3, 2027. Forecasts exist only about two weeks ahead. Source: Open-Meteo forecast HOW THE BALL WILL PLAY Ball speed through the air will feel normal with a normal bounce. Air density 1.199 kg/m³ (0% vs a mild sea-level day) · calculated, not estimated by AI STRINGS FOR THIS EVENT Rough guide For this event, keep your usual 22.5 kg · 50 lb. Probe Racket, mains. If the crosses are strung differently, change them by the same amount. The air is close to a mild day at sea level: no change for it. The surface is not recorded, or there is no rule for it, so nothing was adjusted for it. Air: from the weather forecast. Prepare for this match A model reads the conditions above and recent training, and suggests tactics, warm-up and",
  "entries": 1,
  "shot": "shots/probe-player-tournament.jpg"
}
```
### ok linked parent opens Finance and waits 20 s
```json
{
  "name": "linked parent opens Finance and waits 20 s",
  "ok": true,
  "notes": [],
  "apiCalls": 3,
  "denied": [
    "403 /api/players/cmy1t4g460001y9vrql4a08sq/finance",
    "403 /api/players/cmy1t4g460001y9vrql4a08sq/finance/summary",
    "403 /api/players/cmy1t4g460001y9vrql4a08sq/finance"
  ],
  "console": [
    "Failed to load resource: the server responded with a status of 403 (Forbidden)",
    "Failed to load resource: the server responded with a status of 403 (Forbidden)",
    "Failed to load resource: the server responded with a status of 403 (Forbidden)"
  ],
  "screen": "Finance Read-only Money in and out for the season: costs, prize money and support, against a budget. No access to this player's finances Only Probeplayer can share this. Ask them to sign in, open Finance, choose the Access tab, pick “View” next to your name and press Grant.",
  "skeletons": 0,
  "shot": "shots/probe-parent-finance-after-20s.jpg"
}
```
### ok player grants the parent finance access, parent reloads Finance
```json
{
  "name": "player grants the parent finance access, parent reloads Finance",
  "ok": true,
  "notes": [],
  "screen": "Finance Read-only Money in and out for the season: costs, prize money and support, against a budget. You have read-only access. You can view but not edit any data. Overview Entries Budget Insights Season 2026 · 2026-01-01 to 2026-12-31 €0 Income €47 Costs -€47 Net Entry fees · €47",
  "shot": "shots/probe-parent-finance-granted.jpg"
}
```

## Limits and production defaults
```json
{
  "browsing": {
    "pageViews": 120,
    "apiCalls": 67,
    "firstLimited": null,
    "visibleTextAfter": null
  },
  "reload": {
    "reloads": 40,
    "loggedOutAfter": null,
    "url": "http://localhost:5180/dashboard/player"
  },
  "hammer": {
    "goodLogins40": {
      "attempts": 40,
      "first429AtAttempt": null,
      "statuses": [
        200
      ]
    },
    "badLogins": {
      "attempts": 35,
      "first429AtAttempt": 31,
      "statuses": [
        401,
        429
      ]
    },
    "goodLoginSameAddressAfter": 429,
    "goodLoginOtherAddressAfter": 200,
    "signup": {
      "attempts": 35,
      "first429AtAttempt": 31,
      "statuses": [
        400,
        429
      ]
    },
    "forgot": {
      "attempts": 14,
      "first429AtAttempt": 11,
      "statuses": [
        200,
        429
      ]
    },
    "resendSharesTheMailBucket": 429,
    "resetPassword": {
      "attempts": 35,
      "first429AtAttempt": 31,
      "statuses": [
        400,
        429
      ]
    },
    "spellings": {
      "/api/auth//login": {
        "right": 404,
        "wrong": 404
      },
      "/api//auth/login": {
        "right": 404,
        "wrong": 404
      },
      "//api/auth/login": {
        "right": 404,
        "wrong": 404
      },
      "/api/auth/LOGIN": {
        "right": 429,
        "wrong": 429
      },
      "/api/auth/login/": {
        "right": 429,
        "wrong": 429
      },
      "/api/auth/%6Cogin": {
        "right": 401,
        "wrong": 401
      },
      "/api/auth/./login": {
        "right": 429,
        "wrong": 429
      }
    },
    "doubledSlashHammer": {
      "attempts": 35,
      "first429AtAttempt": null,
      "statuses": [
        404
      ]
    },
    "doubledSlashThroughWebProxy": 429,
    "ipv6SameSlash64": {
      "first429AtAttempt": 31
    },
    "ipv6NextSlash64": 401,
    "profilePerAddress": {
      "first429AtAttempt": 61,
      "statuses": [
        200,
        429
      ]
    },
    "general": {
      "first429AtRequest": 283
    },
    "sessionCheckAfterGeneralExhausted": 200,
    "otherPersonSameMoment": 200
  },
  "exhaustedInBrowser": {
    "url": "http://localhost:5180/dashboard/coach",
    "text": "TennisAI Coach Something went wrong Couldn't load the dashboard. Try again Home Players Log Training Calendar More Set up your coaching profile Answer a few quick questions — pick an option or write your own. You can change these later. Question 1 of 5 How long have you been coaching? Under 2 years 2–5 years 5–10 years 10+ years Skip for now Next Close"
  },
  "productionDefaults": {
    "health": {
      "ok": true,
      "db": "up",
      "dbLatencyMs": 1,
      "version": "0.1.0",
      "uptimeSeconds": 188,
      "emailEnabled": false,
      "mailTransport": null,
      "signupOpen": false,
      "calendar": {
        "lastImportAt": "2026-12-24T16:54:02.439Z",
        "sources": []
      },
      "time": "2026-12-24T16:57:15.994Z"
    },
    "signupPolicy": {
      "minorAgeThreshold": 14,
      "passwordMinLength": 8,
      "signupOpen": false,
      "emailAvailable": false
    },
    "adultSignup": {
      "status": 503,
      "body": "{\"message\":\"Registration is temporarily unavailable — this server cannot send verification emails yet. Nothing has been saved. Please ask your coach.\",\"code\":\"signup_mail_unavailable\"}"
    },
    "childSignup": {
      "status": 503,
      "body": "{\"message\":\"Accounts for under-14s cannot be opened on this server yet, because it cannot send the approval email to a parent or guardian. Nothing has been saved. Please ask your coach.\",\"code\":\"guardian_mail_unavailable\"}"
    }
  }
}
```
