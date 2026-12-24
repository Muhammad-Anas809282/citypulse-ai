# CityPulse AI

A civic platform for Karachi. Citizens report city problems, AI sorts them, departments fix them in the open.
All ten phases are built.

**In a hurry? Open [citypulse-ai.vercel.app/demo](https://citypulse-ai.vercel.app/demo) and press "Play it for me".** One report goes through the whole platform in three minutes. All data is simulated and all people are fictional.

```
npm install
npm run dev        # http://localhost:5180
npm test           # contrast, access rules, navigation, demo data, community, reporting, map, score, route, commute, department, platform, public site, small-screen and guided demo rules, heartbeat and loading screen, fonts, stores
npm run build
vercel deploy --prod # publishes this folder to citypulse-ai.vercel.app
```

## The guided demo

`/demo` starts it. It is also on the public page, in the account menu, in search, and in the footer.

One open manhole on University Road goes from Ayesha's photo to a repair she agrees to, in fifteen steps, as three people. The guide
presses the platform's own buttons: nothing is recorded, and a step only counts when the data shows its result.

- **Play it for me** runs by itself. **Step by step** waits for Next, or for a presentation clicker (Page Down).
- Press anything in the app and the guide stops, so a question can be answered. Play goes on from there. Ctrl + . pauses and goes on.
- The list of steps skips ahead, and really does the steps between. A finished step can be shown again.
- **Reset demo** puts all data back for the next person, in about a second.
- It needs no network once the app has loaded. Only the map pictures come from outside.

The steps are in `src/config/story.ts` (words and seconds), `src/domain/story.ts` (when each one is done), `src/data/story.ts` (the report
and the cast) and `src/app/guide/script.ts` (what is pressed). The guide finds buttons by their visible names, so after renaming one,
play the demo once.

## Where things live

| Folder | Holds |
| --- | --- |
| `src/styles/tokens.css` | Every colour, light and dark. The only place to change them |
| `src/components/ui` | Component library. Import from `@/components/ui` |
| `src/components/shell` | Sidebar, bottom bar, top bar, role switcher, command palette, shortcuts list, notices, loading shapes, notification bell |
| `src/components/community` | Incident cards, comments, actions, profiles, notification list |
| `src/components/report` | Reporting wizard, AI check, duplicates, preview, timeline, repair answer |
| `src/components/map` | Leaflet as React parts: `MapScreen` (a map with a panel that becomes a sheet), `CityMap`, `MapMarker`, `MapShape`, `MapPopup`, `HeatLayer`, `PinMap`. Loaded only when a screen needs it |
| `src/components/explorer` | The city map screen: layers, filters, popups, City Pulse panel, reports list |
| `src/components/commute` | Route planner, place search, route map and ribbons, saved commutes, journeys, history |
| `src/components/department` | The portal: the shared `Desk`, job cards, next step, dialogs, proof, work log, road notice, charts |
| `src/components/guide`, `src/app/guide` | The guided demo: its strip, pointer and last card, and the clock, hands, script and player behind them |
| `src/components/landing` | The public site: page frame with eased scrolling, `CityVeins` (roads and pulses on canvas), hero, live figures, story, map preview, showcases, commute scene, footer |
| `src/components/admin` | Administration: decision lists, audit lines, platform health, risk map, unsaved-changes guard, agreement chart |
| `src/components/media` | Drawn scenes, uploads, video player, photo viewer, before and after slider |
| `src/config/navigation.ts` | Every screen: path, phase and required capability. Routes and the bottom bar are generated from it |
| `src/config/shortcuts.ts` | Every keyboard shortcut. The help window shows this list |
| `src/app/screens.ts` | The file behind each screen, its loading shape, and the early fetching |
| `src/lib/motion.ts`, `src/lib/snap.ts` | The curves and times everything moves with, and where a sheet comes to rest |
| `src/config/public.ts` | Addresses and sections of the public site |
| `src/domain` | Types, access rules, severity and status meaning, feed, comment, search and reporting rules, plus the map's own: `city` (readings, zones), `explorer` (filters, view, groups), `pulse` (the score), and the journeys': `network` (roads, shortest way), `conditions` (what floods and queues cost), `routing`, `transit` (buses), `commute`, and the departments': `operations` (stages, who may do what, officers), `priority` (the score), `performance` (every figure), and the platform's: `platform` (rules, settings, moderation, appeals, access), `zones` (boundaries), `audit` (the sealed log), `intelligence` (how good the AI is, clusters, district risk), and the public site's: `ripple` (how a pulse spreads along the roads), `showcase` (its figures). No React |
| `src/data/source.ts` | `CityDataSource`, the interface a real API will implement, with live events shaped like Socket.IO messages. Signing in, files, AI and routes have doors of their own. `tests/doors.test.ts` lists them all, and fails when a screen goes round one |
| `src/data/ai` | The simulated AI: its vocabulary, `triageService`, `insightService`, `routeAnalyst`, the portal's `risk`, `evidence` and `performance` readers, and administration's `forecast` and `moderation`, the pieces Gemini replaces |
| `src/data/routing` | `routeService`, the door to route planning. It runs in a web worker, so the map stays smooth. Also the road network and the demo bus lines |
| `src/styles/fonts.css`, `src/assets/fonts` | Made by `scripts/build-fonts.py`: only the letters, width and weights in use |
| `src/boot`, `vite.config.ts` | The loading screen, written into `index.html` so that it shows before any script |
| `src/data/geo`, `src/data/signals.ts` | District borders and road lines from OpenStreetMap contributors (ODbL), and the invented readings drawn on them |
| `src/data/mediaStore.ts` | Uploaded photos and videos, kept in this browser's IndexedDB |
| `src/data/auth.ts` | Simulated phone sign-in. Accounts stay in this browser |
| `src/data/platform.ts`, `src/data/modelRuns.ts` | Demo administrators, the staff list, first appeals and requests, and past AI answers |
| `src/store` | Zustand stores: theme, session, community, report draft, directory, platform, interface, toasts. `admin.ts` holds every administrator action, checked and logged in one place |

## The public site

`http://localhost:5180/` is open to everyone. Nothing on it is a picture of the product: the map, the AI box, the route planner, the
scores and the department queue are the real parts, reading the same demo data. A report sent in the app changes the figures there.

- The hero draws Karachi's own roads from OpenStreetMap. Each pulse starts at a real open report and runs along the streets. Press the city to
  start one nearby, or use the buttons at the bottom right to pause it or move on.
- "Write it the way you would say it" runs the simulated AI on anything typed. Try a phone number, or something that is not a city problem.
- "Know about the water before you reach it" plans three trips against today's demo floods. "Open this in the planner" carries the trip over.
- Department queue rows and "Open the KWSC desk" open the portal as Imran Qureshi, with no sign-in.
- `/demo` starts the guided demo. `/about` says what is real, what is made up, and where typed text goes. Both can reset the demo.

The way back to it from inside is "Public website", in the account menu at the bottom of the sidebar.

## On a phone, a tablet and the keyboard

- **Phones, under 768 px.** Four main screens and "More" sit in a bar at the bottom. Maps fill the screen and their panel is a sheet with three
  heights: drag its head, press the arrow, or use the arrow keys. Under 640 px tables become cards, and dialogs rise from the bottom and can be pulled down.
- **Tablets.** The menu is a rail of icons. Press the logo for the whole menu. Figures and settings use two columns.
- **Fingers.** Sizes follow the pointer, not the width: anything touched answers to at least 44 by 44 px, also on a large touch screen.
- **Keyboard.** Ctrl + / lists every shortcut. Each new screen says its name to screen readers and takes the focus.
- **Weak connections.** A strip says when the connection goes. A screen that cannot load keeps the menu around it and says why. Screens are fetched when
  a link is hovered, touched or focused, and never early for people who asked to save data.

## Demo accounts

"Continue as Ayesha" on the sign-in page opens a citizen with reports, replies and alerts already in place. Any
11-digit mobile number makes a new account; the code is shown on screen and nothing is sent. Switch to the department
or admin role from the bottom of the sidebar. Department staff sign in at `/staff/sign-in`, for example with `KWSC-1042`; the code is shown on screen, and there is a one-press desk for each of the six departments. Administrators use the same page: `CP-0001` is Sana Baloch, `CP-0002` is Omar Farid. Profile, then "Reset demo data", puts everything back.

## Trying the AI report

Report an issue, then pick a sample such as "Open manhole" and press Continue. The manhole sample finds a matching
report nearby. After sending, the AI check arrives by itself in a few seconds, and then the report waits for its department. On the tracking
page, "Open it at KMC" takes that department's desk with this very report open. "Streetlight out at the Block 7 bus stop" in My reports is already waiting for an answer.

## Trying the city map

City map opens on open reports and flood risk. "In 3 hours" shows the simulated forecast. Layers adds traffic, road
hazards, drains and waste, power cuts, the heatmap, scores by district and department zones. "Show on map" beside an AI
note opens the view that proves it. Every view is in the address, so any of them can be shared as a link. Send a report and it
appears here at once and moves the City Pulse Score.

The score is arithmetic, not AI: each district starts at 100 and loses points for open problems, late repairs and rough
conditions. The rules are in `src/domain/pulse.ts` and are explained on screen under "How it is worked out".

## Trying the smart commute

Smart commute, then a sample trip, plans over about 13,000 real sections of Karachi road with the same floods, queues and
citizen reports the City map shows. Compare up to three ways, change how you travel or when you leave, and press a hazard to see it on
the map. "Ammi and Abbu" under My commutes is the clearest story: the usual way is under water, so it shows a way round and
"Preview alert" shows what would arrive before leaving. "Start journey", then "Play the trip", runs a whole journey in seconds and adds it to History.

A route is arithmetic, not AI: minutes on each road, plus what its water, works and reports are worth. A road under water too deep for the way
you travel is used only when there is no other. The written advice and anything about a later hour are marked as simulated AI.

## Trying the department portal

Sign in as Imran Qureshi of KWSC. The overview shows what needs a decision, by the simulated AI priority score. Open "Sewage mixing
with the water line", accept it and send the best match. Then "Crew is on site", tick the steps, "Show that it is fixed" with a demo photo, and
a fictional neighbour answers after about 14 seconds. Kamran Shah sends work back the first time ("Nullah overflowing into Street 14"). Reports
sent by Ayesha wait for a real answer: "Open it as the citizen" switches sides.

On work beside a main road, "Tell drivers" puts up a road notice. The city map shows it at once, and a closed road sends drivers around it in Smart commute.

The score is points for severity, confirmations, time used, danger in the words, a worsening forecast and failed repairs. The AI only
supplies the danger and the forecast. The rules are in `src/domain/priority.ts` and are shown beside every report.

## Trying the administration

Sign in at `/staff/sign-in` as Sana Baloch, or switch role in the sidebar. The overview lists what waits for a person.

- **Moderation.** The AI holds back a report it is unsure about, and nobody else sees it until a person decides. To make one, take a sample
  in Report an issue, remove the photo and write about something that is not a city problem. After sending, "Open it as moderator" switches sides.
- **Appeals.** As Ayesha, open "Branches touching the wires in Block 13" and ask for a second look. "Open it as administrator" answers it.
- **Verification.** "Ask for access" on the staff sign-in page has a filled-in example, Danyal Rehmani. Approve him, then sign in with `KWSC-1163`.
- **Priority rules.** Move a slider and see which open reports would change places before anything is saved.
- **Jurisdictions.** Choose an office, then press districts on the map. Reports and officers move with them.
- **AI intelligence.** "The city" shows the simulated 24-hour forecast and clusters. "The model" shows how often people kept the AI's answer.
- **Audit log.** "Try to change one" edits a copy and shows where the seal breaks.

Settings, then "Reset demo data", puts everything back and keeps you signed in.

## Demo and live builds

`VITE_DATA_MODE` chooses, when the app is built. Without it you get the demo, which needs no server. With `live`, every door refuses until there
is a server, so each screen says that it could not load. It never falls back to invented data. The plan for the server is `docs/backend-plan.md`.

An AI answer beside someone's work is asked for with `useReading` (`src/lib/useReading.ts`) from `src/data/ai/readings`. The simulated one answers
in the same frame. A real one may take its time, or fail, and the screen says so.

## Adding a finished screen

1. Build the page in `src/pages`.
2. Add one line to `screens` in `src/app/screens.ts`, with the shape it has while loading. It replaces the placeholder at that path.
3. Raise `CURRENT_PHASE` in `src/config/phases.ts` when the phase starts.

## Colour rules

Harbour is the platform. Bougainvillea pink marks AI output only. Severity colours mean danger only.
