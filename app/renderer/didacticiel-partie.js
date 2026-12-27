// La leçon en partie : sa fenêtre couvre la zone du plateau ; #didacticiel y tourne vers le joueur,
// puis se dessine (didacticiel.js).
(() => {
  window.cyber.onState(({ rotation, view }) => {
    const turned = rotation === 90 || rotation === 270;
    const { style } = document.getElementById('didacticiel');
    style.setProperty('--w', turned ? '100vh' : '100vw');
    style.setProperty('--h', turned ? '100vw' : '100vh');
    style.setProperty('--turn', `${rotation}deg`);
    window.CyberLesson.update(view);
  });
})();
