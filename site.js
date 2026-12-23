(() => {
  'use strict';
  const $ = sel => document.querySelector(sel);
  const all = sel => Array.from(document.querySelectorAll(sel));
  const menu = $('.menu'), nav = $('#nav');
  const simple = matchMedia('(prefers-reduced-motion: reduce)');
  function navigation(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    nav.classList.toggle('open', open);
  }
  menu.addEventListener('click',() => navigation(!nav.classList.contains('open')));
  document.addEventListener('click',e => { if (!menu.contains(e.target)) navigation(false); });
  document.addEventListener('keydown',e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      navigation(false);
      menu.focus();
    }
  });
  const modalChange = () => document.dispatchEvent(new Event('dialogchange'));
  function openModal(dialog) {
    if (!dialog.open) dialog.showModal();
    modalChange();
  }
  all('dialog').forEach(dialog => {
    dialog.querySelector('[data-close]').addEventListener('click',() => dialog.close());
    dialog.addEventListener('close',modalChange);
    dialog.addEventListener('click',e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
  });
  const spot = $('#visionneuse'), video = $('video');
  $('[data-film]').addEventListener('click',() => {
    if (!video.src) video.src = 'assets/spot.mp4';
    openModal(spot);
    video.play().catch(() => { /* Les commandes restent accessibles. */ });
  });
  spot.addEventListener('close',() => {video.pause();video.currentTime = 0;});

  const gallery = $('#galerie'), cards = all('.product'), zoom = $('#loupe');
  function slide(dir) {
    const step = cards[1].offsetLeft - cards[0].offsetLeft;
    const max = gallery.scrollWidth - gallery.clientWidth;
    const pos = gallery.scrollLeft;
    const next = dir > 0 && pos >= max-2 ? 0 : dir < 0 && pos <= 2 ? max :
      dir > 0 ? (Math.floor((pos+2)/step)+1)*step : (Math.ceil((pos-2)/step)-1)*step;
    gallery.scrollTo({left:next,behavior:simple.matches ? 'instant' : 'smooth'});
  }
  all('[data-slide]').forEach(btn => btn.addEventListener('click',() => slide(+btn.dataset.slide)));
  let photo = 0;
  function showPhoto(i) {
    photo = (i+cards.length)%cards.length;
    const card = cards[photo];
    const image = card.querySelector('img').cloneNode();
    image.loading = 'eager';
    $('#grandVisuel').className = card.classList[1];
    $('#grandVisuel').replaceChildren(image);
    const caption = card.querySelector('figcaption');
    $('#nomPhoto').textContent = caption.firstChild.textContent.trim() + ' · ' + caption.querySelector('span').textContent;
    openModal(zoom);
  }
  cards.forEach((card,i) => card.querySelector('button').addEventListener('click',() => showPhoto(i)));
  all('[data-view]').forEach(btn => btn.addEventListener('click',() => showPhoto(photo+Number(btn.dataset.view))));
  function arrows(event, callback) {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    callback(event.key === 'ArrowLeft' ? -1 : 1);
  }
  zoom.addEventListener('keydown',e => arrows(e, d => showPhoto(photo+d)));
  gallery.addEventListener('keydown',e => arrows(e,slide));

  const proofs = all('[data-proof]'), proof = $('#preuve'), previewImg = $('#proofImg'), detailBtn = $('#detailBtn');
  let chosen = 0;
  function showProof(i, single = false) {
    chosen = (i+proofs.length)%proofs.length;
    const source = proofs[chosen];
    const per = source.querySelector('.three') ? 3 : source.querySelector('.grid-cut') ? 4 : 1;
    const name = source.parentNode.querySelector('strong').textContent;
    $('#previewBg').className = source.parentNode.classList[1];
    previewImg.src = 'assets/etiquettes/'+source.dataset.proof+'.webp';
    previewImg.alt = name + (per > 1 && !single ? ', planche de ' + per + ' étiquettes' : ', étiquette à plat');
    previewImg.parentNode.classList.toggle('one', single && per === 4);
    previewImg.parentNode.classList.toggle('bee', single && per === 3);
    $('#titrePlanche').textContent = name.split(' · ')[0];
    $('#proofSize').textContent = per === 1 ? 'Étiquette entière de 10 × 5 cm · ' + source.parentNode.querySelector('figcaption span').textContent :
      single ? 'Chaque étiquette mesure ' + realSize(per) + '.' : 'Planche de 10 × 5 cm · ' + per + ' étiquettes de ' + realSize(per) + ' à découper vous-même.';
    detailBtn.hidden = per === 1;
    detailBtn.textContent = single ? 'Revoir la planche entière' : 'Agrandir une étiquette';
    detailBtn.onclick = () => showProof(chosen,!single);
    openModal(proof);
  }
  proofs.forEach((button,i) => button.addEventListener('click',() => showProof(i)));
  all('[data-proof-step]').forEach(button => button.addEventListener('click',() => showProof(chosen+Number(button.dataset.proofStep))));
  proof.addEventListener('keydown',e => arrows(e, d => showProof(chosen+d)));

  // Tout le contenu de la file est local et disparaît quand on quitte la page.
  const atelier = $('#atelier'), title = $('#atelierTitre'), form = $('#ajout');
  const summary = $('#recap'), mail = $('#mailView'), qty = $('#qte');
  const visual = $('#visuel'), error = $('#erreur'), send = $('#valider');
  const choices = all('[data-amount]'), steps = all('[data-step]');
  const requests = [];
  let editing = -1, thumb = null, filename = '', decoding = 0, selected = null;
  const number = new Intl.NumberFormat('fr-FR');
  const count = () => requests.reduce((s,item) => s+item.qty,0);
  const units = n => number.format(n) + (n === 1 ? ' étiquette' : ' étiquettes');

  const perSheet = () => Number(form.elements.pose.value);
  const realSize = per => per === 4 ? '5 × 2,5 cm' : per === 3 ? '5 × 3 cm' : '10 × 5 cm';
  const pages = item => Math.ceil(item.qty/item.per);
  const sheets = value => number.format(value) + (value === 1 ? ' planche' : ' planches');

  function view(panel,label) {
    [form, summary, mail].forEach(part => { part.hidden = part !== panel; });
    title.textContent = label;
    openModal(atelier);
    atelier.scrollTop = 0;
    title.focus({preventScroll:true});
  }
  function updateQty(value) {
    if (value !== undefined) qty.value = value;
    const v = qty.valueAsNumber;
    for (const btn of choices) btn.setAttribute('aria-pressed',String(+btn.dataset.amount === v));
    steps[0].disabled = !v || v <= +qty.min;
    steps[1].disabled = v >= +qty.max;
    qty.setCustomValidity(qty.value && !/^\d+$/.test(qty.value) ? 'Indiquez un nombre entier d’étiquettes.' : '');
    const per = perSheet();
    const total = Math.ceil(v/per);
    $('#nbPlanches').textContent = !qty.validity.valid ? '' : sheets(total) + ' de 10 × 5 cm' +
      (per > 1 ? ' à découper' + (v % per ? ' · ' + number.format(total * per) + ' emplacements' : '') : '');
  }
  all('[name=pose]').forEach(el => el.addEventListener('change',() => updateQty()));
  qty.addEventListener('input',() => updateQty());
  choices.forEach(btn => btn.addEventListener('click',() => updateQty(btn.dataset.amount)));
  steps.forEach(btn => btn.addEventListener('click',() => {
    updateQty(Math.max(1, Math.min(+qty.max, Math.trunc(qty.valueAsNumber || 0) + +btn.dataset.step)));
  }));

  function setImage(image = null, name = '') {
    decoding++;
    thumb = image;
    filename = name;
    visual.value = '';
    $('#selection').hidden = visual.hidden = !!thumb;
    $('#imageRecue').hidden = !thumb;
    $('#filename').textContent = filename;
    if (thumb) $('#mini').src = thumb.toDataURL('image/webp',.8);
    else $('#mini').removeAttribute('src');
    error.textContent = '';
    send.disabled = false;
  }
  $('#supprimer').addEventListener('click',() => {setImage(); visual.focus();});
  visual.addEventListener('change',async () => {
    const file = visual.files[0];
    if (!file) return;
    setImage();
    if (!['image/jpeg','image/webp','image/png'].includes(file.type)) {
      error.textContent = 'Choisissez une image JPG, PNG ou WebP pour l’aperçu.';
      return;
    }
    const token = decoding;
    const image = new Image();
    const url = URL.createObjectURL(file);
    send.disabled = true;
    try {
      image.src = url;
      await image.decode();
      if (token !== decoding) return;
      const factor = Math.min(1, 960/image.naturalWidth, 480/image.naturalHeight);
      const small = document.createElement('canvas');
      small.width = Math.max(1,Math.round(image.naturalWidth*factor));
      small.height = Math.max(1,Math.round(image.naturalHeight*factor));
      small.getContext('2d').drawImage(image,0,0,small.width,small.height);
      setImage(small,file.name);
    } catch {
      if (token !== decoding) return;
      setImage();
      error.textContent = 'L’image ne peut pas être lue. Essayez un autre fichier ou continuez sans aperçu.';
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  function add(i = -1, per = 1) {
    editing = i;
    const item = requests[i];
    form.reset();
    form.elements.pose.value = String(item?.per || per);
    updateQty(item ? item.qty : 100);
    $('#produit').value = item ? item.name : '';
    setImage(item?.image,item?.file);
    send.textContent = item ? 'Enregistrer la modification' : 'Ajouter à la file';
    $('#annuler').hidden = !requests.length;
    view(form, item ? 'Modifier l’étiquette' : 'Votre étiquette');
  }

  function sync() {
    const total = count();
    all('[data-queue]').forEach(button => {button.hidden = !total;});
    $('#count').textContent = total < 10000 ? number.format(total) : '9 999+';
    $('.basket').setAttribute('aria-label','Ma file, '+units(total));
    $('.return-file').textContent = 'Ma file · ' + units(total);
    $('#total').textContent = units(total);
    $('#nbTotal').textContent = sheets(requests.reduce((sum,item) => sum + pages(item),0)) + ' de 10 × 5 cm';
    window.labelPress?.show(requests,selected);
  }
  function el(tag, label) {
    const node = document.createElement(tag);
    if (label) node.textContent = label;
    return node;
  }
  function recap() {
    if (!requests.length) return add();
    const list = $('#liste');
    list.replaceChildren();
    requests.forEach((item,i) => {
      const row = el('li');
      row.className = 'entry';
      if (item.image) {
        const image = el('img');
        image.src = item.image.toDataURL('image/webp', .82);
        image.alt = '';
        row.append(image);
      } else {
        const ticket = el('span',String(i+1).padStart(2,'0'));
        ticket.className = 'mini-ticket';
        ticket.setAttribute('aria-hidden','true');
        row.append(ticket);
      }
      const text = el('div');
      const name = item.name || item.file || 'Étiquette ' + (i+1);
      const edit = el('button','Modifier'), del = el('button','Supprimer');
      edit.setAttribute('aria-label','Modifier ' + name);
      del.setAttribute('aria-label','Supprimer ' + name);
      edit.onclick = () => add(i);
      del.onclick = () => {
        requests.splice(i,1);
        if (selected === item) selected = requests.at(-1);
        sync();
        recap();
      };
      text.append(el('strong',name), el('p',units(item.qty)), el('small',realSize(item.per) + ' · ' + sheets(pages(item)) + (item.per > 1 ? ' à découper' : '')));
      if (requests.length > 1) {
        const see = el('button','Voir');
        see.setAttribute('aria-label','Voir sur l’imprimante, '+name);
        see.onclick = () => preview(item);
        text.append(see);
      }
      text.append(edit, del);
      row.append(text);
      list.append(row);
    });
    view(summary,'Votre file');
  }
  form.addEventListener('submit',e => {
    e.preventDefault();
    if (!form.reportValidity() || send.disabled) return;
    selected = {name:$('#produit').value.trim(),qty:qty.valueAsNumber,per:perSheet(),image:thumb,file:filename};
    if (editing === -1) requests.push(selected);
    else requests[editing] = selected;
    sync();
    recap();
  });
  all('[data-new]').forEach(btn => btn.addEventListener('click',() => add(-1,btn.hasAttribute('data-four') ? 4 : 1)));
  all('[data-queue]').forEach(btn => btn.addEventListener('click',recap));
  $('#encore').addEventListener('click',() => add());
  $('#annuler').addEventListener('click',recap);
  $('#retour').addEventListener('click',recap);
  atelier.addEventListener('close',() => {setImage();});
  function preview(item) {
    selected = item;
    window.labelPress?.show(requests, selected, true);
    atelier.close();
    $('#motion').focus({preventScroll:true});
    $('#imprimante').scrollIntoView({block:'center',behavior:simple.matches ? 'instant' : 'smooth'});
  }
  $('#voir').addEventListener('click',() => preview(selected));

  // Le lien mailto prépare le texte. Seul le visiteur peut joindre ses fichiers et envoyer.
  const message = $('#message'), help = $('#aideMail');
  function mailLink() {
    const subject = 'Demande de devis pour ' + units(count());
    $('#ouvrirMail').href = 'mailto:labelprintdevis@gmail.com?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(message.value.replace(/\n/g,'\r\n'));
    help.textContent = 'L’envoi se fait dans votre messagerie.';
  }
  $('#demander').addEventListener('click',() => {
    const lines = requests.map((it,i) => {
      const label = it.name || 'Modèle ' + (i+1);
      return '• ' + label + ' — ' + units(it.qty) + ' de ' + realSize(it.per) +
        ' (' + sheets(pages(it)) + (it.per > 1 ? ' de ' + it.per + ' à découper' : '') + ')' + (it.file ? ' · ' + it.file : '');
    });
    message.value = ['Bonjour LabelPrint,','','Je souhaite un devis pour ' + units(count()) + '.','',
        ...lines,'','Au total, ' + sheets(requests.reduce((s,it) => s+pages(it),0)) + ' de 10 × 5 cm.','Merci de me préciser le prix et le délai.','','Bonne journée !'].join('\n');
    mailLink();
    view(mail,'Demande de devis');
  });
  message.addEventListener('input',mailLink);
  $('#copier').addEventListener('click',async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      help.textContent = 'Demande copiée. Collez-la dans votre e-mail.';
    } catch {
      message.focus();
      message.select();
      help.textContent = 'Le texte est sélectionné. Copiez-le et collez-le dans votre e-mail.';
    }
  });
})();
