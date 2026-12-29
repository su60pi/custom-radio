(function () {
  'use strict';

  // Reliable radio-browser.info servers in order of fastest response
  var SERVERS = [
    'https://de2.api.radio-browser.info',
    'https://de1.api.radio-browser.info',
    'https://fi1.api.radio-browser.info'
  ];

  var TABS = ['top', 'india', 'favs', 'search'];
  var REQUEST_TIMEOUT_MS = 15000;
  var FAV_KEY = 'custom_radio_favs_v1';

  var currentTab = 'top';
  var stations = [];
  var selectedIndex = 0;
  var currentStation = null;
  var isPlaying = false;
  var cpuWakeLock = null;
  var favorites = loadFavorites();

  function acquireWakeLock() {
    if (cpuWakeLock || !navigator.requestWakeLock) return;
    try {
      cpuWakeLock = navigator.requestWakeLock('cpu');
    } catch (e) {
      cpuWakeLock = null;
    }
  }

  function releaseWakeLock() {
    if (!cpuWakeLock) return;
    try {
      cpuWakeLock.unlock();
    } catch (e) {}
    cpuWakeLock = null;
  }

  var audio = document.getElementById('audio');
  var stationListEl = document.getElementById('station-list');
  var statusMsgEl = document.getElementById('status-msg');
  var nowPlayingEl = document.getElementById('now-playing');
  var playerStateEl = document.getElementById('player-state');
  var tabBadgeEl = document.getElementById('tab-badge');
  var searchBarEl = document.getElementById('search-bar');
  var searchInputEl = document.getElementById('search-input');
  var contentEl = document.getElementById('content');
  var softLeftEl = document.getElementById('soft-left');
  var softCenterEl = document.getElementById('soft-center');

  function loadFavorites() {
    try {
      var raw = localStorage.getItem(FAV_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
    } catch (e) {
      // ignore storage errors
    }
  }

  function isFav(station) {
    if (!station) return false;
    var id = station.stationuuid || station.url_resolved || station.url;
    for (var i = 0; i < favorites.length; i++) {
      var fid = favorites[i].stationuuid || favorites[i].url_resolved || favorites[i].url;
      if (fid === id) return true;
    }
    return false;
  }

  function toggleFav(station) {
    if (!station) return;
    var id = station.stationuuid || station.url_resolved || station.url;
    var idx = -1;
    for (var i = 0; i < favorites.length; i++) {
      var fid = favorites[i].stationuuid || favorites[i].url_resolved || favorites[i].url;
      if (fid === id) {
        idx = i;
        break;
      }
    }
    if (idx >= 0) {
      favorites.splice(idx, 1);
      setPlayerState('Removed from Favs');
    } else {
      favorites.unshift({
        stationuuid: station.stationuuid || '',
        name: station.name || 'Unknown',
        country: station.country || '',
        bitrate: station.bitrate || 0,
        url: station.url || '',
        url_resolved: station.url_resolved || station.url || ''
      });
      setPlayerState('Saved to Favs');
    }
    saveFavorites();
    if (currentTab === 'favs') {
      stations = favorites.slice();
      if (selectedIndex >= stations.length) {
        selectedIndex = Math.max(0, stations.length - 1);
      }
    }
    renderList();
  }

  function createXHR() {
    try {
      return new XMLHttpRequest({ mozSystem: true });
    } catch (e) {
      return new XMLHttpRequest();
    }
  }

  function fetchWithFallback(path, serverIndex, onSuccess, onError) {
    if (serverIndex >= SERVERS.length) {
      onError('All servers failed. Check internet.');
      return;
    }
    var url = SERVERS[serverIndex] + path;
    var xhr = createXHR();
    var done = false;

    function retryNext() {
      if (done) return;
      done = true;
      fetchWithFallback(path, serverIndex + 1, onSuccess, onError);
    }

    xhr.open('GET', url, true);
    xhr.timeout = REQUEST_TIMEOUT_MS;
    xhr.responseType = 'text';

    xhr.onload = function () {
      if (done) return;
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          done = true;
          onSuccess(data);
        } catch (e) {
          retryNext();
        }
      } else {
        retryNext();
      }
    };

    xhr.onerror = retryNext;
    xhr.ontimeout = retryNext;

    try {
      xhr.send();
    } catch (e) {
      retryNext();
    }
  }

  function showMessage(text) {
    stationListEl.innerHTML = '';
    statusMsgEl.textContent = text;
    statusMsgEl.classList.remove('hidden');
  }

  function renderList() {
    stationListEl.innerHTML = '';
    if (!stations.length) {
      if (currentTab === 'favs') {
        showMessage('No favorites yet.\nPress Left Softkey on a station to save it.');
      } else if (currentTab === 'search') {
        showMessage('Type a name and press Enter to search.');
      } else {
        showMessage('No stations found.');
      }
      updateSoftkeys();
      return;
    }

    statusMsgEl.classList.add('hidden');
    var currentId = currentStation
      ? (currentStation.stationuuid || currentStation.url_resolved || currentStation.url)
      : '';

    for (var i = 0; i < stations.length; i++) {
      var st = stations[i];
      var stId = st.stationuuid || st.url_resolved || st.url;
      var li = document.createElement('li');
      li.className = 'station-item';
      if (i === selectedIndex) li.className += ' selected';
      if (stId && stId === currentId && isPlaying) li.className += ' playing';

      var info = document.createElement('div');
      info.className = 'station-info';

      var nameEl = document.createElement('div');
      nameEl.className = 'station-name';
      nameEl.textContent = (st.name || 'Unnamed Station').trim();

      var meta = [];
      if (st.country) meta.push(st.country);
      if (st.codec) meta.push(st.codec);
      if (st.bitrate) meta.push(st.bitrate + ' kbps');
      var metaEl = document.createElement('div');
      metaEl.className = 'station-meta';
      metaEl.textContent = meta.join(' • ') || 'Live Stream';

      info.appendChild(nameEl);
      info.appendChild(metaEl);
      li.appendChild(info);

      if (isFav(st)) {
        var star = document.createElement('span');
        star.className = 'fav-star';
        star.textContent = '★';
        li.appendChild(star);
      }

      (function (idx) {
        li.addEventListener('click', function () {
          selectedIndex = idx;
          playStation(stations[idx]);
          renderList();
        });
      })(i);

      stationListEl.appendChild(li);
    }

    scrollSelectedIntoView();
    updateSoftkeys();
  }

  function scrollSelectedIntoView() {
    var items = stationListEl.querySelectorAll('.station-item');
    if (items[selectedIndex] && items[selectedIndex].scrollIntoView) {
      items[selectedIndex].scrollIntoView(false);
    }
  }

  function updateSoftkeys() {
    var st = stations[selectedIndex];
    softLeftEl.textContent = isFav(st) ? 'Unfav' : 'Fav';
    softCenterEl.textContent = isPlaying ? 'STOP' : 'PLAY';
  }

  function setPlayerState(text) {
    playerStateEl.textContent = text;
  }

  function playStation(station) {
    if (!station) return;
    var streamUrl = station.url_resolved || station.url;
    if (!streamUrl) {
      setPlayerState('Invalid stream URL');
      return;
    }

    currentStation = station;
    nowPlayingEl.textContent = (station.name || 'Unknown').trim();
    setPlayerState('Connecting...');

    try {
      audio.pause();
      audio.mozAudioChannelType = 'content';
      audio.src = streamUrl;
      audio.load();
      var playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(function () {
          setPlayerState('Playback error - try another');
          isPlaying = false;
          updateSoftkeys();
        });
      }
    } catch (e) {
      setPlayerState('Playback error - try another');
      isPlaying = false;
      updateSoftkeys();
    }
  }

  function stopPlayback() {
    try {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch (e) {}
    isPlaying = false;
    releaseWakeLock();
    setPlayerState('Stopped');
    renderList();
  }

  audio.addEventListener('playing', function () {
    isPlaying = true;
    acquireWakeLock();
    setPlayerState('Playing live');
    renderList();
  });

  audio.addEventListener('waiting', function () {
    setPlayerState('Buffering...');
  });

  audio.addEventListener('error', function () {
    if (!audio.getAttribute('src')) return;
    isPlaying = false;
    releaseWakeLock();
    var code = audio.error ? audio.error.code : 0;
    var label = {
      1: 'Aborted',
      2: 'Network error',
      3: 'Decode error',
      4: 'Format unsupported'
    }[code] || ('Error ' + code);
    setPlayerState(label + ' - try next');
    renderList();
  });

  function loadTab(tab) {
    currentTab = tab;
    selectedIndex = 0;

    var tabEls = document.querySelectorAll('.tab');
    for (var i = 0; i < tabEls.length; i++) {
      tabEls[i].classList.toggle('active', tabEls[i].getAttribute('data-tab') === tab);
    }

    tabBadgeEl.textContent = tab.charAt(0).toUpperCase() + tab.slice(1);

    if (tab === 'search') {
      searchBarEl.classList.remove('hidden');
      contentEl.classList.add('with-search');
      stations = [];
      renderList();
      searchInputEl.focus();
      return;
    }

    searchBarEl.classList.add('hidden');
    contentEl.classList.remove('with-search');
    searchInputEl.blur();

    if (tab === 'favs') {
      stations = favorites.slice();
      renderList();
      return;
    }

    showMessage('Loading stations...');
    var path = tab === 'india'
      ? '/json/stations/bycountrycodeexact/IN?limit=50&order=clickcount&reverse=true&hidebroken=true&codec=AAC'
      : '/json/stations/topclick/50?hidebroken=true&codec=AAC';

    fetchWithFallback(
      path,
      0,
      function (data) {
        stations = Array.isArray(data) ? data : [];
        selectedIndex = 0;
        renderList();
      },
      function (errMsg) {
        showMessage(errMsg + '\nPress Right Softkey to retry.');
      }
    );
  }

  function runSearch(query) {
    var q = (query || '').trim();
    if (!q) return;
    searchInputEl.blur();
    showMessage('Searching "' + q + '"...');
    var path = '/json/stations/search?name=' + encodeURIComponent(q) + '&limit=40&order=clickcount&reverse=true&hidebroken=true';
    fetchWithFallback(
      path,
      0,
      function (data) {
        stations = Array.isArray(data) ? data : [];
        selectedIndex = 0;
        renderList();
      },
      function (errMsg) {
        showMessage(errMsg);
      }
    );
  }

  function nextTab() {
    var idx = TABS.indexOf(currentTab);
    loadTab(TABS[(idx + 1) % TABS.length]);
  }

  function prevTab() {
    var idx = TABS.indexOf(currentTab);
    loadTab(TABS[(idx - 1 + TABS.length) % TABS.length]);
  }

  document.addEventListener('keydown', function (e) {
    var key = e.key;

    if (document.activeElement === searchInputEl) {
      if (key === 'Enter') {
        e.preventDefault();
        runSearch(searchInputEl.value);
      } else if (key === 'SoftRight') {
        e.preventDefault();
        nextTab();
      } else if (key === 'ArrowDown') {
        e.preventDefault();
        searchInputEl.blur();
      }
      return;
    }

    switch (key) {
      case 'ArrowDown':
        e.preventDefault();
        if (stations.length) {
          selectedIndex = (selectedIndex + 1) % stations.length;
          renderList();
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (stations.length) {
          selectedIndex = (selectedIndex - 1 + stations.length) % stations.length;
          renderList();
        }
        break;
      case 'Enter':
        e.preventDefault();
        if (stations[selectedIndex]) {
          var st = stations[selectedIndex];
          var same = currentStation &&
            (currentStation.stationuuid || currentStation.url_resolved || currentStation.url) ===
            (st.stationuuid || st.url_resolved || st.url);
          if (same && isPlaying) {
            stopPlayback();
          } else {
            playStation(st);
          }
        }
        break;
      case 'SoftLeft':
        e.preventDefault();
        if (stations[selectedIndex]) {
          toggleFav(stations[selectedIndex]);
        }
        break;
      case 'ArrowRight':
        e.preventDefault();
        nextTab();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        prevTab();
        break;
      case 'SoftRight':
        e.preventDefault();
        nextTab();
        break;
      case 'Backspace':
        if (currentTab === 'search' && searchInputEl.value) {
          searchInputEl.focus();
        }
        break;
    }
  });

  // Tab click support for desktop/touch devices
  var tabButtons = document.querySelectorAll('.tab');
  for (var i = 0; i < tabButtons.length; i++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        loadTab(btn.getAttribute('data-tab'));
      });
    })(tabButtons[i]);
  }

  // Initial load
  loadTab('top');
})();
