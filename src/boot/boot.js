// Runs inside index.html, before any file of the app. Keep it small and in plain script: there is no build step for it.
;(function (boot) {
  var note = boot.querySelector('.boot-note')
  function say(state, words) {
    if (!boot.isConnected || boot.dataset.state === 'done') return
    boot.dataset.state = state
    note.textContent = words
  }
  function lost() {
    if (navigator.onLine === false) say('offline', 'You are offline. CityPulse AI opens by itself when the connection is back.')
    else say('failed', 'A part of CityPulse AI did not arrive. The connection may have dropped.')
  }
  setTimeout(function () {
    if (!boot.dataset.state) say('slow', 'This is taking longer than usual. It is still loading.')
  }, 10000)
  // landed.ts calls this when the loading screen has gone. Listeners that stay would keep it in memory.
  var ends = new AbortController()
  boot.leave = function () { ends.abort() }
  addEventListener('error', function (e) {
    var at = e.target
    if (at && at.rel === 'stylesheet') {
      // The app would open without its styles, so landed.ts leaves this screen where it is.
      lost()
      boot.dataset.bare = ''
    } else if (at && at.tagName === 'SCRIPT') lost()
    // Something broke on the way in. If the first screen comes up all the same, nobody needs to know.
    else if (!at || !at.tagName) setTimeout(function () { say('failed', 'CityPulse AI could not start. Trying again usually helps.') }, 1500)
  }, { capture: true, signal: ends.signal })
  // A computer with too much to do answers late. Then only the bar goes on, and the rest leaves its share to the app.
  // The beat that is on is finished first, so nothing stops halfway.
  var last = performance.now(), late = 0
  var watch = setInterval(function () {
    var now = performance.now()
    late += Math.max(0, now - last - 110)
    last = now
    if (boot.isConnected && late < 350) return
    clearInterval(watch)
    var beat = boot.querySelector('.living-body').getAnimations()[0]
    var into = beat ? beat.currentTime % 4000 : 4000
    setTimeout(function () { boot.dataset.calm = '' }, Math.max(0, 1500 - into))
  }, 100)
  addEventListener('online', function () { if (boot.isConnected && boot.dataset.state && boot.dataset.state !== 'done') location.reload() }, { signal: ends.signal })
  boot.querySelector('button').onclick = function () { location.reload() }
})(document.getElementById('boot'))
