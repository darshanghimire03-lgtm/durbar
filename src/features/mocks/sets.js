<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Durbar · Sets</title>
<link rel="stylesheet" href="/src/features/mocks/mocks.css">
<style>
@media (min-width:700px){
body{--u:clamp(16px,min(1.8vw,2.5vh),28px);font-size:var(--u)}
header,section{max-width:none}
header{padding:1.4em 2em 1em;gap:1em}
h1{font-size:2em}
header small{font-size:1em}
section{padding:1.4em 2em 2em;gap:1em}
svg{width:1.5em;height:1.5em}
.icon{width:2.8em;height:2.8em}
.grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,20em),1fr));gap:1em}
.tile{gap:1em;padding:1.2em;border-radius:1.4em;min-height:6em}
.tile i{width:3.6em;height:3.6em;border-radius:.8em}
.tile i svg{width:2em;height:2em}
.tile b{font-size:1.2em}
.tile small,small{font-size:.9em}
.main{font-size:1.1em;min-height:3.2em}
}
</style>
</head>
<body>
<main id="app">
<header><div><h1>Units</h1><small>Loading...</small></div></header>
<section></section>
</main>
<script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/9.23.0/firebase-auth-compat.js"></script>
<script src="/firebase-config.js"></script>
<script src="/src/features/mocks/common.js"></script>
<script src="/src/features/mocks/sets.js"></script>
</body>
</html>