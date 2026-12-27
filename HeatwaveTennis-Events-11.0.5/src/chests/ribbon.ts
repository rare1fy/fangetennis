import type { Paint } from '../ui/paint';
/** Arched satin banner. (x,y) is the caption centre, width includes both folded tails. */
export function drawRibbon(p: Paint, text: string, x: number, y: number, w: number) {
  const g = p.g;
  g.save();
  g.translate(x, y);
  g.scale(w / 600, w / 600);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    g.beginPath();
    g.moveTo(162, 6);
    g.bezierCurveTo(206, -11, 251, -5, 292, 11);
    g.quadraticCurveTo(301, 16, 291, 24);
    g.lineTo(267, 41);
    g.lineTo(279, 74);
    g.quadraticCurveTo(282, 86, 269, 82);
    g.bezierCurveTo(239, 74, 209, 66, 176, 62);
    g.quadraticCurveTo(165, 60, 165, 47);
    p.finish(p.grad(181, 15, 286, 37, '#0b2062', '#0f44af', '#236af4', '#3087ff', '#52a7ff'), '#06173e', 7);
    g.beginPath();
    g.moveTo(233, -0.5);
    g.quadraticCurveTo(268, 3, 290, 15);
    g.quadraticCurveTo(287, 22, 265, 33);
    g.lineTo(282, 17);
    g.quadraticCurveTo(262, 10, 233, 7);
    p.finish('#87dcff');
    g.beginPath();
    g.moveTo(166, 31);
    g.quadraticCurveTo(162, 56, 177, 59);
    g.quadraticCurveTo(196, 57, 217, 52);
    g.quadraticCurveTo(222, 46, 224, 35);
    p.finish(p.grad(166, 29, 218, 48, '#224da9', '#0a3381', '#092065'), '#081940', 5);
    g.restore();
  }
  function silk() {
    g.beginPath();
    g.moveTo(-222, -31);
    g.bezierCurveTo(-131, -49, 131, -49, 222, -31);
    g.quadraticCurveTo(245, -26, 239, -8);
    g.lineTo(222, 44);
    g.quadraticCurveTo(220, 55, 204, 50);
    g.bezierCurveTo(125, 35, -125, 35, -204, 50);
    g.quadraticCurveTo(-220, 55, -222, 44);
    g.lineTo(-239, -8);
    g.quadraticCurveTo(-245, -26, -222, -31);
    g.closePath();
  }
  g.save();
  g.translate(0, 4);
  silk();
  p.finish('#031334', '#031334', 7);
  g.restore();
  silk();
  p.finish(p.grad(0, -44, 0, 53, '#8ddaff', '#3489ff', '#2464ed', '#164cd3', '#79bfff'), '#051539', 7);
  g.save();
  g.clip();
  for (const sign of [-1, 1]) {
    g.save();
    g.scale(sign, 1);
    g.beginPath();
    g.moveTo(115, -55);
    g.lineTo(251, -32);
    g.lineTo(230, 57);
    g.lineTo(116, 48);
    p.finish(
      p.grad(148, 2, 234, 26, '#4c9fff00', '#3f96fc3a', '#89dfff6e', '#3288f6d4', '#1549c6', '#2776ff'),
    );
    g.restore();
  }
  g.beginPath();
  g.moveTo(-235, -14);
  g.quadraticCurveTo(-234, -24, -218, -26);
  g.bezierCurveTo(-120, -42, 120, -42, 218, -26);
  g.quadraticCurveTo(234, -24, 235, -14);
  g.quadraticCurveTo(227, -20, 213, -20);
  g.bezierCurveTo(109, -33, -109, -33, -213, -20);
  p.finish('#92e7ff8f');
  g.beginPath();
  g.moveTo(-218, 42);
  g.bezierCurveTo(-144, 24, 144, 24, 218, 42);
  g.lineTo(217, 51);
  g.bezierCurveTo(144, 33, -144, 33, -217, 51);
  p.finish('#80dfff70');
  g.restore();
  p.actionText(text, 0, -2, 48, 386);
  g.restore();
}
