// Läuft im Seitenkontext (MAIN world): liest den eingeloggten Benutzernamen aus dem
// von chess.com selbst bereitgestellten window.context und reicht ihn per DOM-Attribut weiter.
(() => {
  const set = () => {
    const u = window.context && window.context.user;
    if (u && u.username) {
      document.documentElement.dataset.fgrUser = u.username;
      if (u.avatarUrl) document.documentElement.dataset.fgrAvatar = u.avatarUrl;
    }
  };
  set();
  let n = 0;
  const iv = setInterval(() => { set(); if (document.documentElement.dataset.fgrUser || ++n > 20) clearInterval(iv); }, 500);
  // games against the coach or a bot are not in chess.com's public game data: the board on the page hands out their PGN
  document.addEventListener("fgr-get-pgn", () => {
    let pgn = "";
    try { const b = document.querySelector("wc-chess-board"); pgn = (b && b.game && b.game.getPGN && b.game.getPGN()) || ""; } catch {}
    document.dispatchEvent(new CustomEvent("fgr-pgn", { detail: String(pgn) }));
  });
  // your own moves on the board: the positions of the line up to the move that is shown (the review rates them)
  document.addEventListener("fgr-get-line", () => {
    let fens = [];
    try { const b = document.querySelector("wc-chess-board"); fens = (b && b.game && b.game.getHistoryFENs && b.game.getHistoryFENs()) || []; } catch {}
    document.dispatchEvent(new CustomEvent("fgr-line", { detail: JSON.stringify(fens) }));
  });
  // chess.com's focus view (key Z) has no move list: the length of the game and going to a move come from the board
  const game = () => { const b = document.querySelector("wc-chess-board"); return b && b.game; };
  document.addEventListener("fgr-get-length", () => {
    let n = 0; try { n = game().getRawLines()[0].length; } catch {}
    document.dispatchEvent(new CustomEvent("fgr-length", { detail: String(n) }));
  });
  document.addEventListener("fgr-go", (e) => {
    try {
      const g = game(), { ply, from } = JSON.parse(e.detail);
      if (from >= 0 && ply === from + 1) g.moveForward();
      else if (from >= 0 && ply === from - 1) g.moveBackward();
      else { if (from < 0 && g.resetToMainLine) g.resetToMainLine(); g.selectLineStart(); for (let i = 0; i < ply; i++) g.moveForward(); }
    } catch {}
  });
})();
