(() => {
  'use strict';
  const canvas = document.querySelector('#ruban');
  const ctx = canvas.getContext('2d');
  const theatre = document.querySelector('#imprimante');
  const control = document.querySelector('#motion');
  const key = document.querySelector('#power');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stock = ['zeste', 'alto', 'citron', 'matcha', 'nocturne'].map(name => {
    const image = new Image();
    image.src = 'assets/bobine/' + name + '.webp';
    return image;
  });
  const largeur = 800, pas = 400;
  const cache = new WeakMap();
  let palette = stock.slice(), ready = false, inView = true;
  let playing = !reduced.matches, raf, last, exposure = .075, time = 0;
  let insertedAt = null, feeding = false;
  const n = new Intl.NumberFormat('fr-FR');

  function centered(g, label, y, size, face = 'DM') {
    do {
      g.font = (face === 'DM' ? '900 ' : 'italic 900 ') + size-- + 'px ' + face + ',sans-serif';
    } while (g.measureText(label).width > 665 && size > 22);
    g.fillText(label, 400, y, 675);
  }

  // Une seule vignette par modèle. Les fichiers d’origine ne quittent pas l’onglet.
  function vignette(item) {
    if (cache.has(item)) return cache.get(item);
    const sheet = document.createElement('canvas');
    sheet.width = largeur;
    sheet.height = pas + 8;
    const g = sheet.getContext('2d');
    g.fillStyle = '#fffefa';
    g.fillRect(0,0,largeur,pas+8);
    g.strokeStyle = '#ccc6bc';
    g.lineWidth = 2;
    g.setLineDash([6,7]);
    g.beginPath();
    g.moveTo(6,1);
    g.lineTo(794,1);
    g.stroke();
    g.beginPath();
    if (g.roundRect) g.roundRect(16, 10, 768, 380, 23);
    else g.rect(16, 10, 768, 380);
    g.clip();
    if (item.per === 3) {
      // Trois bandes verticales de 30 × 50 mm. Préserver les proportions du fichier.
      const source = item.image || vignette({...item,per:1});
      for (const pos of [.04,.35,.66]) {
        g.save();
        const width=768*.3;
        g.translate(16+pos*768+width/2,200);
        g.rotate(-Math.PI/2);
        g.fillStyle = '#fff';
        g.fillRect(-190,-width/2,380,width);
        if (item.image) {
          const s = Math.min(380/source.width,width/source.height);
          g.drawImage(source,-source.width*s/2,-source.height*s/2,source.width*s,source.height*s);
        } else {
          g.drawImage(source,16,10,768,380,-190,-width/2,380,width);
        }
        g.strokeStyle='#615d6c';g.lineWidth=1.6;g.setLineDash([6,5]);
        g.strokeRect(-190,-width/2,380,width);
        g.restore();
      }
    } else if (item.per === 4) {
      const mini = vignette({...item,per:1});
      for (const x of [16,400]) for (const y of [10,200]) {
        g.drawImage(mini,16,10,768,380,x,y,384,190);
      }
      g.setLineDash([6,5]);
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(400,10);g.lineTo(400,390);
      g.moveTo(16,200);g.lineTo(784,200);
      g.stroke();
      g.lineDashOffset = 6;
      g.strokeStyle = '#271743';
      g.stroke();
    } else if (item instanceof HTMLImageElement) {
      g.drawImage(item, 16, 10, 768, 380);
    } else if (item.image) {
      const ratio = Math.min(768 / item.image.width, 380 / item.image.height);
      const w = item.image.width * ratio, h = item.image.height * ratio;
      g.fillStyle = 'white';
      g.fillRect(16,10,768,380);
      g.drawImage(item.image,400-w/2,200-h/2,w,h);
    } else {
      g.fillStyle = '#1f1143';
      g.fillRect(16,10,768,380);
      g.fillStyle = '#44fabe';
      g.beginPath();
      g.arc(730, -102, 222, 0, Math.PI*2);
      g.arc(57, 496, 206, 0, Math.PI*2);
      g.fill();
      g.textAlign = 'center';
      centered(g,'LABELPRINT',94,31);
      g.fillStyle = '#fff';
      centered(g,item.name || 'Votre étiquette',234,94,'Fraunces');
      g.fillStyle = '#44fabe';
      centered(g,n.format(item.qty) + (item.qty > 1 ? ' exemplaires' : ' exemplaire'),330,43);
    }
    cache.set(item,sheet);
    return sheet;
  }

  // Projection de la caméra du rendu Blender. Le papier épouse le galet
  // avant de descendre. s mesure la longueur déroulée depuis la fente.
  function edge(x, y, z) {
    const w = 16.09454155 - .163771*x + .935623*y - .312712*z;
    return [
      500 + 500*(4.806537*x + .841335*y + .104328)/w,
      500 - 500*(-.263096*x + 1.503063*y + 4.634892*z - 6.765975)/w
    ];
  }
  const mesh = [];
  let y = -2.141, z = .995;
  for (let j = 0; j <= 192; ++j) {
    const s = j * 1.513 / 48;
    const beta = 1.504 * (1 - Math.exp(-Math.pow(Math.max(0, s-.045) / .448, 1.58))) +
                 .109 * Math.sin(s*2.15-.27) + .062 * Math.sin(.63*s+1.6);
    if (j) {
      y -= Math.cos(beta) * 1.513 / 48;
      z -= Math.sin(beta) * 1.513 / 48;
    }
    const a = edge(-1.511, y, z), b = edge(1.511, y, z);
    mesh.push({x:a[0], y:a[1], width:b[0]-a[0], skew:b[1]-a[1], s});
  }

  function paint() {
    if (!ready) return;
    const scale = canvas.width/750;
    ctx.resetTransform();
    ctx.clearRect(0,0,canvas.width,canvas.height);
    const offset = (palette.length - exposure % palette.length) * pas;
    let prevWave = 0;
    for (let j = 0; j < mesh.length - 1; ++j) {
      const a = mesh[j], b = mesh[j+1];
      const wave = 2.7 * b.s * Math.sin(2.4*time - 1.25*b.s);
      const x = a.x + prevWave, dx = b.x + wave - x;
      prevWave = wave;
      const dy = b.y - a.y + .5*(b.skew-a.skew);
      const row = offset + j * pas / 48, start = row % pas;
      const index = Math.floor(row/pas) % palette.length;
      const dh = pas / 48;
      const band = vignette(palette[index]);
      ctx.setTransform(scale*a.width/largeur, scale*a.skew/largeur,
        scale*dx/dh, scale*dy/dh, scale*(x-100), scale*(a.y-650));
      const first = Math.min(dh, pas - start);
      ctx.drawImage(band,0,start,largeur,first+2.6,0,0,largeur,first+2.6);
      if (first < dh) {
        ctx.drawImage(vignette(palette[(index+1)%palette.length]),0,0,largeur,dh-first+2.6,0,first,largeur,dh-first+2.6);
      }
      // Ombre de la fente et reflet sur le galet
      if (j < 15) {
        ctx.fillStyle = j < 5 ? 'rgba(27,14,32,' + (.67 * Math.exp(-j*.78)) + ')' :
            'rgba(255,255,255,' + (.09 * Math.exp(-((j-8)**2)/10)) + ')';
        ctx.fillRect(0,0,largeur,dh+.4);
      }
    }
  }

  function tick(now) {
    if (now - last >= 1000/40) {
      const dt = Math.min(.09, (now-last)/1000);
      last = now;
      time += dt;
      const elapsed = insertedAt === null ? Infinity : time - insertedAt;
      if (feeding && elapsed < 1.75) {
        const t = Math.min(1, Math.max(0, (elapsed - .38) / 1.37));
        exposure = .075 + t * t * (3 - 2*t);
      } else {
        const speed = elapsed < 4.8 ? .12 : .325 + .116 * Math.sin(time*2.95);
        exposure += dt * speed;
      }
      paint();
    }
    raf = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(raf);
    const description = playing ? 'Mettre l’animation en pause' : 'Relancer l’animation';
    control.querySelector('use').setAttribute('href',playing ? '#pause' : '#play');
    [control,key].forEach(btn => btn.setAttribute('aria-label',description));
    control.title = description;
    if (ready && playing && inView && !document.hidden && !document.querySelector('dialog[open]')) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  }
  function resize() {
    const s = Math.min(1.6, Math.max(.74, canvas.clientWidth * (window.devicePixelRatio || 1) / 750 * 1.35));
    canvas.width = Math.round(s*750);
    canvas.height = Math.round(s*1000);
    paint();
  }
  window.labelPress = {
    show(items, current, feed = false) {
      const ordered = current ? [current,...items.filter(x => x !== current)] : items;
      // Les nouvelles créations apparaissent d’abord, puis les modèles de l’atelier.
      palette = [...stock, ...ordered.slice().reverse()];
      feeding = feed && playing && items.length > 0;
      exposure = items.length && !feeding ? 1.08 : .075;
      insertedAt = items.length ? time : null;
      paint();
    }
  };
  if (!ctx) {
    control.hidden = key.hidden = true;
    return;
  }
  [control,key].forEach(btn => btn.addEventListener('click',() => {playing = !playing; update();}));
  reduced.addEventListener('change',() => {playing = !reduced.matches;update();});
  document.addEventListener('visibilitychange',update);
  document.addEventListener('dialogchange',update);
  window.addEventListener('resize',resize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {inView=entry.isIntersecting;update();}).observe(theatre);
  }
  Promise.all(stock.map(img => img.decode())).then(() => {
    ready = true;
    resize();
    document.querySelector('.fallback').hidden = true;
    update();
  }).catch(() => {
    ready = false;
    control.hidden = key.hidden = true;
  });
})();
