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
  let editing = -1, artwork = [], decoding = 0, selected = null;
  const number = new Intl.NumberFormat('fr-FR');
  const count = () => requests.reduce((s,item) => s+item.qty,0);
  const units = n => number.format(n) + (n === 1 ? ' étiquette' : ' étiquettes');

  const perSheet = () => Number(form.elements.pose.value);
  const realSize = per => per === 4 ? '5 × 2,5 cm' : per === 3 ? '5 × 3 cm' : '10 × 5 cm';
  const pages = item => Math.ceil(item.qty/item.per);
  const sheets = value => number.format(value) + (value === 1 ? ' planche' : ' planches');

  // Les deux prix de chaque offre viennent de la grille visible.
  const tiers = new Map(all('[data-sheets]').map(row => [Number(row.dataset.sheets), row]));
  const minimum = Math.min(...tiers.keys());
  const packActive = () => form.elements.offre.value === 'pack';
  const designActive = () => form.elements.service.value === 'design';
  const money = n => n == null ? 'Sur devis' : number.format(n) + ' € HT';
  const serviceName = it => it.design ? 'Avec conception' : 'Sans conception';
  function priceFor(it) {
    const offer = it.pack ? $('#gamme') : tiers.get(Math.max(minimum,pages(it)));
    if (!offer) return null;
    return Number(offer.querySelector('[data-service="'+(it.design ? 'design' : 'print')+'"] data').value);
  }
  function estimate() {
    const costs = requests.map(priceFor);
    return costs.includes(null) ? 'Sur devis' : money(costs.reduce((a,b) => a+b,0));
  }
  function showPress(feed = false) {
    const items = requests.flatMap(it => it.pack ? it.parts : [it]);
    window.labelPress?.show(items,selected?.pack ? selected.parts[0] : selected,feed);
  }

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
    const pack = packActive();
    const cost = design => priceFor({pack,qty:v,per,design});
    const valid = pack || qty.validity.valid;
    $('#pricePrint').textContent = valid ? money(cost(false)) : '—';
    $('#priceDesign').textContent = valid ? money(cost(true)) : '—';
    const note = pack ? (designActive() ? 'Une création et deux variantes de nom ou de couleur.' : 'Préparez trois fichiers prêts à imprimer.') :
      (designActive() ? 'Une proposition et deux séries de corrections mineures incluses.' : 'Vous fournissez le fichier prêt à imprimer.');
    const extra = !pack && valid && total < minimum ? ' Minimum facturé de 10 planches.' : '';
    $('#scope').textContent = note + extra + ' Hors livraison.';
  }
  function switchOffer() {
    const pack = packActive();
    $('#perSheet').hidden = $('#perSheet').disabled = qty.disabled = $('#amountFields').hidden = pack;
    $('#packSummary').hidden = $('#variants').hidden = !pack;
    $('#productLabel').textContent = pack ? 'Produit 1' : 'Nom du produit';
    $('#produit').placeholder = pack ? 'Bougie Figue' : 'Confiture de fraises';
    $('#previewLabel').textContent = pack ? 'Aperçus des 3 modèles' : 'Aperçu de votre visuel';
    $('#chooseLabel').textContent = pack ? 'Choisir les images' : 'Choisir une image';
    visual.multiple = pack;
    if (artwork.length > 1) renderImages();
    $('#imageTip').textContent = (pack ? 'Sélectionnez jusqu’à 3 images dans l’ordre des produits. ' : '') +
      'JPG, PNG ou WebP. Les aperçus restent sur votre appareil. Joignez vos originaux à l’e-mail.';
    send.textContent = editing >= 0 ? 'Enregistrer la modification' : pack ? 'Ajouter le pack à la file' : 'Ajouter à la file';
    title.textContent = pack ? 'Pack découverte de gamme' : editing >= 0 ? 'Modifier l’étiquette' : 'Votre étiquette';
    updateQty();
  }
  all('[name=offre]').forEach(el => el.addEventListener('change',switchOffer));
  all('[name=pose],[name=service]').forEach(el => el.addEventListener('change',() => updateQty()));
  qty.addEventListener('input',() => updateQty());
  choices.forEach(btn => btn.addEventListener('click',() => updateQty(btn.dataset.amount)));
  steps.forEach(btn => btn.addEventListener('click',() => {
    updateQty(Math.max(1, Math.min(+qty.max, Math.trunc(qty.valueAsNumber || 0) + +btn.dataset.step)));
  }));

  function setImages(images = []) {
    decoding++;
    artwork = images;
    visual.value = '';
    renderImages();
    error.textContent = '';
    send.disabled = false;
  }
  function renderImages() {
    const images = packActive() ? artwork : artwork.slice(0,1);
    $('#selection').hidden = visual.hidden = images.length > 0;
    $('#imageRecue').hidden = !images.length;
    $('#filename').textContent = images.map(entry => entry.file).join(', ');
    all('#imageRecue .extra-mini').forEach(el => el.remove());
    $('#mini').removeAttribute('src');
    images.forEach(({image},i) => {
      const mini = i === 0 ? $('#mini') : el('img');
      if (i) {
        mini.className = 'extra-mini';
        mini.alt = 'Modèle ' + (i+1);
        $('#filename').before(mini);
      }
      mini.src = image.toDataURL('image/webp',.8);
    });
  }
  $('#supprimer').addEventListener('click',() => {setImages(); visual.focus();});
  async function thumbnail(file) {
    const image = new Image();
    const url = URL.createObjectURL(file);
    try {
      image.src = url;
      await image.decode();
      const factor = Math.min(1, 960/image.naturalWidth, 480/image.naturalHeight);
      const small = document.createElement('canvas');
      small.width = Math.max(1,Math.round(image.naturalWidth*factor));
      small.height = Math.max(1,Math.round(image.naturalHeight*factor));
      small.getContext('2d').drawImage(image,0,0,small.width,small.height);
      return {image:small,file:file.name};
    } finally { URL.revokeObjectURL(url); }
  }
  visual.addEventListener('change',async () => {
    const files = Array.from(visual.files);
    if (!files.length) return;
    setImages();
    if (files.length > (packActive() ? 3 : 1)) {
      error.textContent = 'Sélectionnez au maximum une image par modèle.';
      return;
    }
    if (files.some(file => !['image/jpeg','image/webp','image/png'].includes(file.type))) {
      error.textContent = 'Choisissez une image JPG, PNG ou WebP pour l’aperçu.';
      return;
    }
    const token = decoding;
    send.disabled = true;
    try {
      const images = await Promise.all(files.map(thumbnail));
      if (token === decoding) setImages(images);
    } catch {
      if (token !== decoding) return;
      setImages();
      error.textContent = 'L’image ne peut pas être lue. Essayez un autre fichier ou continuez sans aperçu.';
    }
  });
  const productFields = [$('#produit'),$('#variant2'),$('#variant3')];
  function add(i = -1, options = {}) {
    editing = i;
    const item = requests[i];
    form.reset();
    form.elements.pose.value = String(item?.per || options.per || 1);
    form.elements.offre.value = (item?.pack ?? options.pack) ? 'pack' : 'single';
    form.elements.service.value = (item?.design ?? options.design) ? 'design' : 'print';
    qty.value = item?.pack ? 100 : (item?.qty ?? options.qty ?? 100);
    const parts = item?.pack ? item.parts : [item];
    productFields.forEach((field,index) => { field.value = parts[index]?.name || ''; });
    setImages(parts.filter(part => part?.image));
    switchOffer();
    $('#annuler').hidden = !requests.length;
    view(form,title.textContent);
  }

  function sync() {
    const total = count();
    all('[data-queue]').forEach(button => {button.hidden = !total;});
    $('#count').textContent = total < 10000 ? number.format(total) : '9 999+';
    $('.basket').setAttribute('aria-label','Ma file, '+units(total));
    $('.return-file').textContent = 'Ma file · ' + units(total);
    $('#total').textContent = units(total);
    $('#nbTotal').textContent = sheets(requests.reduce((sum,item) => sum + pages(item),0)) + ' de 10 × 5 cm';
    $('#quoteTotal').textContent = estimate();
    showPress();
  }
  function el(tag, label) {
    const node = document.createElement(tag);
    if (label) node.textContent = label;
    return node;
  }
  function recap() {
    const list = $('#liste');
    list.replaceChildren();
    if (!requests.length) return add();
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
      const name = item.pack ? 'Pack découverte de gamme' : item.name || item.file || 'Étiquette ' + (i+1);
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
      text.append(el('strong',name));
      if (item.pack) {
        text.append(el('p','3 × 10 étiquettes de 10 × 5 cm'),el('small',item.parts.map((p,j) => p.name || p.file || 'Produit '+(j+1)).join(' · ')));
      } else {
        text.append(el('p',units(item.qty)), el('small',realSize(item.per) + ' · ' + sheets(pages(item)) + (item.per > 1 ? ' à découper' : '')));
      }
      text.append(el('b',serviceName(item) + ' · ' + money(priceFor(item))));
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
    const design = designActive();
    const data = (field,i) => ({name:field.value.trim(),image:artwork[i]?.image,file:artwork[i]?.file});
    if (packActive()) {
      const parts = productFields.map((field,i) => ({...data(field,i),per:1,qty:10}));
      selected = {pack:true,design,per:1,qty:30,parts,image:parts[0].image};
    } else {
      selected = {...data(productFields[0],0),pack:false,design,qty:qty.valueAsNumber,per:perSheet()};
    }
    if (editing === -1) requests.push(selected);
    else requests[editing] = selected;
    sync();
    recap();
  });
  all('[data-new]').forEach(btn => btn.addEventListener('click',() => add(-1,{
    per:btn.hasAttribute('data-four') ? 4 : 1,
    qty:btn.dataset.start === 'other' ? '' : btn.dataset.start
  })));
  all('.pick-rate[data-service]').forEach(btn => btn.addEventListener('click',() => add(-1,{
    pack:!!btn.closest('#gamme'), qty:btn.closest('[data-sheets]')?.dataset.sheets,
    design:btn.dataset.service === 'design'
  })));
  all('[data-queue]').forEach(btn => btn.addEventListener('click',recap));
  $('#encore').addEventListener('click',() => add());
  $('#annuler').addEventListener('click',recap);
  $('#retour').addEventListener('click',recap);
  atelier.addEventListener('close',() => {if (!atelier.open) setImages();});
  function preview(item) {
    selected = item;
    showPress(true);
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
      const offer = serviceName(it) + ' · ' + money(priceFor(it));
      if (it.pack) {
        const products = it.parts.map((part,j) => '  ' + (j+1) + '. ' + (part.name || 'Produit ' + (j+1)) + (part.file ? ' · '+part.file : ''));
        return ['• Pack découverte de gamme — 3 × 10 étiquettes de 10 × 5 cm · ' + offer,
          it.design ? '  Une création et deux variantes simples.' : '  Trois fichiers prêts à imprimer.', ...products].join('\n');
      }
      const label = it.name || 'Modèle ' + (i+1);
      return '• ' + label + ' — ' + units(it.qty) + ' de ' + realSize(it.per) +
        ' (' + sheets(pages(it)) + (it.per > 1 ? ' de ' + it.per + ' à découper' : '') + ')' + (it.file ? ' · ' + it.file : '') + ' · ' + offer;
    });
    message.value = ['Bonjour LabelPrint,','','Je souhaite un devis pour ' + units(count()) + '.','',
        ...lines,'','Au total, ' + sheets(requests.reduce((s,it) => s+pages(it),0)) + ' de 10 × 5 cm.',
        'Estimation hors livraison · ' + estimate() + '.','Merci de me préciser le prix final et le délai.','','Bonne journée !'].join('\n');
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
