# Durbar

Web client for Durbar. All app data (users, posts, likes, comments, mocks, calendar, units/notes) is read and written through **Cloud Firestore**. Firebase Auth is unchanged. Shorts has been removed.

## Firestore layout the client expects

| Path | Contents |
| --- | --- |
| `users/{uid}` | profile fields (`fullName`, `role`, `section`, `assignedSubject`, `profileImageUrl`, ...) |
| `posts/{postId}` | `authorUid`, `text`, `photos[]`, `privacy`, `createdAt` (ms), `likes{uid:true}`, `comments{uid:{uid,text,createdAt}}` |
| `mocks/{nodeKey}` | `subject`, `questions{questionId:{...}}` |
| `calendar/{year}` | `{month:{type:{eventId:{...}}}}` |
| `calendar/national_day` | `{ "MM-DD": {...} }` |
| `units/{subjectKey}/unitItems/{unitId}` | unit fields plus `notes{noteId:{...}}` |

## Realtime Database (invite links only)

| Path | Contents |
| --- | --- |
| `invite/proflinks/{token}` | `{accessToken: "<token>"}` |

The signup page `/signup/prof/{token}` checks this path in the Realtime Database. After the account is created, `/api/prof-signup` re-checks the token with the Admin SDK and sets `role: "professor"` on `users/{uid}` in Firestore. Deploy `database.rules.json` to the Realtime Database.

`firestore.rules` is a starting point. Review it before publishing.

The posts feed query orders by `createdAt`. If Firestore asks for an index, open the link in the console error once.

## Environment variables

See `.env.example`. `FIREBASE_DATABASE_URL` is used for the invite-link check (defaults to the project's default RTDB URL). `FIREBASE_SERVICE_ACCOUNT` is used by `/api/share` and `/api/notify`.

`api/notify.js` still reads chat messages and `config/app_update` from the Realtime Database, since those belong to the mobile app.

## Project structure

- `src/features/`: one folder per feature (HTML, CSS, JS)
- `src/shared/`: components, services and styles used across features
- `api/`: Vercel functions
- Old `/html/...` URLs redirect in `vercel.json`
