// One set of line icons for the dashboard, the phone app, Training and the panel on chess.com.
// KBIcon("flame", 18) gives the SVG as text; an element with data-kbi="flame" in the page's own HTML is filled when this file loads.
(() => {
  const P = {
    flame: ["M12 3c.6 3.2 5.5 5.2 5.5 10.2A5.5 5.5 0 0 1 12 19a5.5 5.5 0 0 1-5.5-5.6c0-2.1 1-3.6 2.2-4.8.3 1.4 1 2.1 1.8 2.4C10.3 8 10.6 5.2 12 3z", 1],
    daily: ["M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4M9.5 15l1.8 1.8 3.5-3.6"],
    coach: ["M8 20h9.5M9 20c0-4 4-4.5 4-8-1.5 1.3-3.3 1.5-5 1.5L6 12.3 8.5 8 9 5l2.5 1.7C15.5 7.3 17.5 10.5 17 20"],
    board: ["M4 4h16v16H4zM4 12h16M12 4v16M7 8h2M15 16h2"],
    target: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 11.9v.2"],
    book: ["M12 6.5C10 5 7 4.5 4 5v13.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V20"],
    flag: ["M6 21V4M6 4.5h11.5l-2.3 4 2.3 4H6"],
    chart: ["M4 20h16M7 16.5v-4M12 16.5V6M17 16.5V10"],
    gear: ["M4 7.5h9M17.5 7.5H20M4 16.5h2.5M11 16.5h9M15.2 5.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zM8.8 14.2a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6z"],
    home: ["M3.5 11 12 4l8.5 7M6 9.5V20h4.5v-5.5h3V20H18V9.5"],
    grid: ["M4 4h7v7H4zM13 4h7v4h-7zM13 10.5h7V20h-7zM4 13.5h7V20H4z"],
    share: ["M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7"],
    close: ["M6 6l12 12M18 6 6 18"],
    search: ["M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20.5 20.5"],
    refresh: ["M20 11a8 8 0 0 0-14.5-3.5M4.5 4v4h4M4 13a8 8 0 0 0 14.5 3.5M19.5 20v-4h-4"],
    star: ["M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17.1 6.7 20l1.1-6L3.4 9.8l6-.8z"],
    starOn: ["M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17.1 6.7 20l1.1-6L3.4 9.8l6-.8z", 1],
    cup: ["M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2.5M12.5 3.5v2.5"],
    leaf: ["M5 19c0-9 5-14 15-14 0 10-5 14.5-12 14M5 21c1-5 4-8.5 9-10.5"],
    scale: ["M12 4v16M8 20h8M5 7l7-1.5L19 7M5 7l-2.5 6.5a3 3 0 0 0 5 0zM19 7l-2.5 6.5a3 3 0 0 0 5 0z"],
    bolt: ["M13 3 5 13.5h6L10 21l9-11h-6.5z"],
    sound: ["M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"],
    mute: ["M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9.5l5 5M20.5 9.5l-5 5"],
    next: ["M9 5l7 7-7 7"], prev: ["M15 5l-7 7 7 7"], down: ["M6 9.5l6 6 6-6"], up: ["M6 14.5l6-6 6 6"],
    ext: ["M14 4h6v6M20 4l-9 9M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"],
    skip: ["M5 5l8 7-8 7zM18 5v14"],
    first: ["M18 5l-8 7 8 7zM6 5v14"], back: ["M20 12H5M11 6l-6 6 6 6"], fwd: ["M4 12h15M13 6l6 6-6 6"], plus: ["M12 5v14M5 12h14"],
    flip: ["M8 4v15M4.5 15.5 8 19l3.5-3.5M16 20V5M12.5 8.5 16 5l3.5 3.5"],
    user: ["M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"],
    swords: ["M4 4l10.5 10.5M4 4v3.5L13 16.5M20 4 9.5 14.5M20 4v3.5L11 16.5M12.5 18l5-5M6.5 13l5 5M16 16.5l3.5 3.5M8 16.5 4.5 20"],
    list: ["M8.5 6H20M8.5 12H20M8.5 18H20M4 6h.01M4 12h.01M4 18h.01"],
    trophy: ["M8 4h8v5a4 4 0 0 1-8 0zM8 5.5H4.5c0 3 1.5 4.5 3.8 4.7M16 5.5h3.5c0 3-1.5 4.5-3.8 4.7M12 13v4M8.5 20h7M10 17h4"],
    clock: ["M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3 2"],
    check: ["M5 12.5l4.5 4.5L19 7"],
  };
  window.KBIcon = (name, size = 18) => {
    const [d, fill] = P[name] || P.target;
    const paint = fill === 1 ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"';
    return `<svg class="ic ic-${name}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" ${paint}><path d="${d}"/></svg>`;
  };
  document.querySelectorAll("[data-kbi]").forEach((e) => { e.innerHTML = window.KBIcon(e.dataset.kbi, +e.dataset.size || 18); });
})();
