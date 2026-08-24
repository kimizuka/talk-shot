'use strict';

const STORAGE_KEY = 'talkshot-v1';
const AVATAR_COLORS = ['#e11d48', '#ea580c', '#ca8a04', '#16a34a', '#0d9488', '#2563eb', '#7c3aed', '#c026d3'];

let state = null;
let avatarsReady = Promise.resolve();

const AUTOTEST = location.hash === '#autotest';

function defaultState() {
  return {
    channel: 'general',
    topic: '',
    theme: 'light',
    width: 640,
    exportScale: 2,
    showHeader: true,
    users: [],
    messages: [],
  };
}

function sampleState() {
  return {
    channel: 'dev-team',
    topic: '開発チームの雑談・相談',
    theme: 'light',
    width: 640,
    exportScale: 2,
    showHeader: true,
    users: [
      { id: 'u1', name: 'たなか', color: '#2563eb', emoji: '', img: null },
      { id: 'u2', name: 'すずき', color: '#16a34a', emoji: '🦊', img: null },
      { id: 'u3', name: 'bot', color: '#7c3aed', emoji: '🤖', img: null },
    ],
    messages: [
      { id: 'm1', userId: 'u1', time: '10:12', text: 'きのうのリリース、**エラー率が下がってる**の確認しました！\n`v2.3.1` のパッチが効いてそうです', reactions: '🎉 3, 👀 1', edited: false, replies: 0, divider: '8月20日（木）' },
      { id: 'm2', userId: 'u2', time: '10:14', text: 'おお、よかった！ダッシュボードのリンク貼っておきますね\nhttps://example.com/dashboard', reactions: '', edited: false, replies: 2, divider: '' },
      { id: 'm3', userId: 'u2', time: '10:15', text: 'あ、あと [[顧客名はここで伏せ字]] の件も解決済みです', reactions: '🙏 2', edited: true, replies: 0, divider: '' },
      { id: 'm4', userId: 'u1', time: '10:16', text: '@すずき ありがとうございます！助かりました', reactions: '', edited: false, replies: 0, divider: '' },
    ],
  };
}

function uid() {
  return 'x' + Math.random().toString(36).slice(2, 9);
}

const jsonReplacer = (key, value) => key === 'imgDisp' ? undefined : value;

let saveFailed = false;
let saveTimer = null;

function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;

  if (AUTOTEST) {
    return;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state, jsonReplacer));
    saveFailed = false;
  } catch (e) {
    if (!saveFailed) {
      saveFailed = true;
      alert('ブラウザへの自動保存に失敗しました（容量超過の可能性があります）。\n「JSON保存」でバックアップを取ってください。');
    }
  }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}

window.addEventListener('pagehide', saveNow);

const SCALES = [0.5, 0.75, 1, 1.5, 2, 3, 4];

function normalizeState(obj) {
  const s = Object.assign(defaultState(), obj);
  const str = (v) => typeof v === 'string' ? v : '';
  const dataImg = (v) => typeof v === 'string' && /^data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null;

  if (s.exportWidth) {
    const ratio = s.exportWidth / (s.width || 640);

    s.exportScale = SCALES.reduce((a, b) => Math.abs(b - ratio) < Math.abs(a - ratio) ? b : a);
    delete s.exportWidth;
  }

  s.channel = str(s.channel);
  s.topic = str(s.topic);
  s.theme = s.theme === 'dark' ? 'dark' : 'light';
  s.width = Math.min(900, Math.max(420, parseInt(s.width, 10) || 640));
  s.exportScale = SCALES.includes(+s.exportScale) ? +s.exportScale : 2;
  s.showHeader = Boolean(s.showHeader);
  s.users = (Array.isArray(s.users) ? s.users : []).map((u, i) => {
    u = u || {};

    return {
      id: str(u.id) || uid(),
      name: str(u.name),
      color: /^#[0-9a-fA-F]{6}$/.test(u.color) ? u.color : AVATAR_COLORS[i % AVATAR_COLORS.length],
      emoji: str(u.emoji),
      img: dataImg(u.img),
      imgDisp: null,
      pixel: Boolean(u.pixel),
    };
  });
  s.messages = (Array.isArray(s.messages) ? s.messages : []).map((m) => {
    m = m || {};

    return {
      id: str(m.id) || uid(),
      userId: str(m.userId),
      time: str(m.time),
      text: str(m.text),
      reactions: str(m.reactions),
      edited: Boolean(m.edited),
      replies: Math.max(0, parseInt(m.replies, 10) || 0),
      divider: str(m.divider),
    };
  });

  return s;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (raw) {
      return normalizeState(JSON.parse(raw));
    }
  } catch (e) {
  }

  return sampleState();
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function renderMarkup(raw) {
  let s = escapeHtml(raw.replace(/\u0000/g, ''));

  const stash = [];
  const put = (html) => {
    stash.push(html);

    return '\u0000' + (stash.length - 1) + '\u0000';
  };

  s = s.replace(/```([\s\S]*?)```/g, (_, code) => put('<pre><code>' + code.replace(/^\n|\n$/g, '') + '</code></pre>'));
  s = s.replace(/`([^`\n]+)`/g, (_, code) => put('<code>' + code + '</code>'));
  s = s.replace(/\[\[([\s\S]*?)\]\]/g, (_, t) => put('<span class="redact">' + t + '</span>'));
  s = s.replace(/https?:\/\/[^\s<\u0000　-ヿ一-鿿＀-￯]+/g, (m) => put('<span class="link">' + m + '</span>'));
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[\s>])_([^_\n]+)_/g, '$1<i>$2</i>');
  s = s.replace(/~([^~\n]+)~/g, '<s>$1</s>');
  s = s.replace(/@([^\s@,、。！？!?（）()「」<\u0000]+)/g, '<span class="mention">@$1</span>');

  for (let guard = 0; guard < 4 && s.includes('\u0000'); guard++) {
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => stash[+i]);
  }

  return s;
}

function parseReactions(str) {
  if (!str || !str.trim()) {
    return [];
  }

  return str.split(/[,、]/).map((part) => {
    const t = part.trim();

    if (!t) {
      return null;
    }

    const m = t.match(/^(\S+)\s+(\d+)$/);

    if (m) {
      return { emoji: m[1], count: +m[2] };
    }

    return { emoji: t, count: 1 };
  }).filter(Boolean);
}

function avatarStyleAndText(user) {
  if (user.img) {
    const src = (user.pixel && user.imgDisp) ? user.imgDisp : user.img;

    return { style: `background-image:url(${src});background-color:transparent`, text: '' };
  }

  if (user.emoji) {
    return { style: 'background:transparent;font-size:26px', text: user.emoji };
  }

  const initial = (user.name || '?').trim().charAt(0).toUpperCase();

  return { style: `background:${user.color}`, text: initial };
}

const chatEl = document.getElementById('chat');

function renderPreview() {
  chatEl.className = 'chat' + (state.theme === 'dark' ? ' dark' : '');
  chatEl.style.width = state.width + 'px';

  let html = '';

  if (state.showHeader) {
    html += `<div class="chat-header"><div class="ch-name"># ${escapeHtml(state.channel || 'channel')}</div>`;

    if (state.topic) {
      html += `<div class="ch-topic">${escapeHtml(state.topic)}</div>`;
    }

    html += `</div>`;
  }

  html += `<div class="chat-body">`;

  const usersById = new Map(state.users.map((u) => [u.id, u]));

  let prevUserId = null;

  for (const msg of state.messages) {
    const user = usersById.get(msg.userId) || { name: '？', color: '#9ca3af' };

    if (msg.divider) {
      html += `<div class="date-divider"><span>${escapeHtml(msg.divider)}</span></div>`;
      prevUserId = null;
    }

    const grouped = prevUserId === msg.userId;

    prevUserId = msg.userId;

    let body = renderMarkup(msg.text || '');

    if (msg.edited) {
      body += ' <span class="edited">（編集済み）</span>';
    }

    const reactions = parseReactions(msg.reactions);

    let extra = '';

    if (reactions.length) {
      extra += `<div class="reactions">` + reactions.map((r) =>
        `<span class="reaction">${escapeHtml(r.emoji)} <span class="cnt">${r.count}</span></span>`
      ).join('') + `</div>`;
    }

    if (msg.replies > 0) {
      extra += `<div class="thread-link">${msg.replies}件の返信</div>`;
    }

    if (grouped) {
      html += `<div class="msg grouped"><div class="avatar-space"></div><div class="content"><div class="text">${body}</div>${extra}</div></div>`;
    } else {
      const av = avatarStyleAndText(user);

      html += `<div class="msg">
        <div class="avatar" style="${escapeHtml(av.style)}">${escapeHtml(av.text)}</div>
        <div class="content">
          <div class="name-line"><span class="name">${escapeHtml(user.name)}</span><span class="time">${escapeHtml(msg.time || '')}</span></div>
          <div class="text">${body}</div>${extra}
        </div>
      </div>`;
    }
  }

  html += `</div>`;
  chatEl.innerHTML = html;
}

const userListEl = document.getElementById('user-list');
const msgListEl = document.getElementById('msg-list');

function renderUserEditor() {
  userListEl.innerHTML = '';
  state.users.forEach((user, i) => {
    const card = document.createElement('div');

    card.className = 'user-card';

    const av = avatarStyleAndText(user);

    card.innerHTML = `
      <div class="head">
        <div class="avatar-thumb" style="${escapeHtml(av.style)}">${escapeHtml(av.text)}</div>
        <input type="text" data-f="name" value="${escapeHtml(user.name)}" placeholder="表示名" style="flex:1">
        <input type="color" data-f="color" value="${escapeHtml(user.color)}" title="イニシャル背景色">
        <button class="ghost del" data-act="del" title="削除">✕</button>
      </div>
      <div class="btnrow" style="align-items:center">
        <input type="text" data-f="emoji" value="${escapeHtml(user.emoji || '')}" placeholder="絵文字アイコン（例 🦊）" style="width:150px" ${user.img ? 'disabled title="画像を外すと絵文字アイコンを使えます"' : ''}>
        <button data-act="upload">画像を選択</button>
        ${user.img ? '<button data-act="clearimg" class="ghost">画像を外す</button>' : ''}
        <input type="file" accept="image/*" hidden>
      </div>
      ${user.img ? `<label style="display:flex;align-items:center;gap:4px;margin-top:6px;font-size:12px;color:var(--ui-muted)">
        <input type="checkbox" data-act="pixel" ${user.pixel ? 'checked' : ''}>くっきり表示（低解像度アイコン向け・ドット絵風）
      </label>` : ''}`;

    card.addEventListener('input', (evt) => {
      const f = evt.target.dataset.f;

      if (!f) {
        return;
      }

      user[f] = evt.target.value;

      const av2 = avatarStyleAndText(user);
      const thumb = card.querySelector('.avatar-thumb');

      thumb.style.cssText = av2.style;
      thumb.textContent = av2.text;
      update();
    });
    card.querySelector('[data-act="del"]').addEventListener('click', () => {
      state.users.splice(i, 1);
      update(true);
    });

    const fileInput = card.querySelector('input[type="file"]');

    card.querySelector('[data-act="upload"]').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];

      if (!file) {
        return;
      }

      resizeImageToDataURL(file).then(async (dataUrl) => {
        user.img = dataUrl;
        user.imgDisp = user.pixel ? await deriveAvatar(dataUrl, true) : null;
        update(true);
      }).catch(() => {
        alert('画像を読み込めませんでした。別のファイルをお試しください。');
      });
    });

    const clearBtn = card.querySelector('[data-act="clearimg"]');

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        user.img = null;
        user.imgDisp = null;
        user.pixel = false;
        update(true);
      });
    }

    const pixelCheck = card.querySelector('[data-act="pixel"]');

    if (pixelCheck) {
      pixelCheck.addEventListener('change', async () => {
        user.pixel = pixelCheck.checked;
        user.imgDisp = (user.pixel && user.img) ? await deriveAvatar(user.img, true) : null;
        update(true);
      });
    }

    userListEl.appendChild(card);
  });
}

function avatarDevicePx() {
  return Math.round(38 * state.exportScale);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.addEventListener('load', () => resolve(img));
    img.addEventListener('error', () => reject(new Error('image load failed')));
    img.src = src;
  });
}

function makeSmoothCanvas(w, h) {
  const canvas = document.createElement('canvas');

  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext('2d');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  return { canvas, ctx };
}

async function resizeImageToDataURL(file) {
  const url = URL.createObjectURL(file);

  try {
    const img = await loadImage(url);
    const min = Math.min(img.width, img.height);
    const size = Math.min(min, 512);
    const { canvas, ctx } = makeSmoothCanvas(size, size);

    ctx.drawImage(img, (img.width - min) / 2, (img.height - min) / 2, min, min, 0, 0, size, size);

    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function deriveAvatar(dataUrl, pixel) {
  let img;

  try {
    img = await loadImage(dataUrl);
  } catch (e) {
    return dataUrl;
  }

  const T = avatarDevicePx();
  const { canvas, ctx } = makeSmoothCanvas(T, T);

  if (pixel && img.width <= T) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, T, T);

    return canvas.toDataURL('image/png');
  }

  let cur = img;
  let w = img.width;

  while (w / 2 >= T) {
    const step = makeSmoothCanvas(Math.round(w / 2), Math.round(cur.height / 2));

    step.ctx.drawImage(cur, 0, 0, step.canvas.width, step.canvas.height);
    cur = step.canvas;
    w = cur.width;
  }

  ctx.drawImage(cur, 0, 0, T, T);

  return canvas.toDataURL('image/png');
}

function refreshEditorThumbs() {
  const cards = userListEl.children;

  state.users.forEach((u, i) => {
    const thumb = cards[i] && cards[i].querySelector('.avatar-thumb');

    if (thumb) {
      const av = avatarStyleAndText(u);

      thumb.style.cssText = av.style;
      thumb.textContent = av.text;
    }
  });
}

async function refreshAvatars(force) {
  const targets = state.users.filter((u) => u.img && u.pixel && (force || !u.imgDisp));

  if (!targets.length) {
    return;
  }

  await Promise.all(targets.map(async (u) => {
    u.imgDisp = await deriveAvatar(u.img, true);
  }));
  renderPreview();
  refreshEditorThumbs();
}

function renderMsgEditor() {
  msgListEl.innerHTML = '';
  state.messages.forEach((msg, i) => {
    const card = document.createElement('div');

    card.className = 'msg-card';

    const hasUser = state.users.some((u) => u.id === msg.userId);
    const userOptions = (hasUser ? '' : '<option value="" selected>（削除されたメンバー）</option>') + state.users.map((u) =>
      `<option value="${escapeHtml(u.id)}" ${u.id === msg.userId ? 'selected' : ''}>${escapeHtml(u.name)}</option>`
    ).join('');

    card.innerHTML = `
      <div class="head">
        <select data-f="userId" style="flex:1">${userOptions}</select>
        <input type="text" data-f="time" value="${escapeHtml(msg.time)}" placeholder="10:24" style="width:70px">
        <button class="ghost" data-act="up" title="上へ">↑</button>
        <button class="ghost" data-act="down" title="下へ">↓</button>
        <button class="ghost" data-act="dup" title="複製">⧉</button>
        <button class="ghost del" data-act="del" title="削除">✕</button>
      </div>
      <textarea data-f="text" placeholder="メッセージ本文">${escapeHtml(msg.text)}</textarea>
      <div class="meta-row" style="margin-top:8px">
        <input type="text" data-f="reactions" value="${escapeHtml(msg.reactions)}" placeholder="リアクション（例: 👍 3, 🎉 1）">
        <input type="text" data-f="divider" value="${escapeHtml(msg.divider)}" placeholder="日付区切り（例: 8月20日）">
      </div>
      <div class="opts">
        <label><input type="checkbox" data-f="edited" ${msg.edited ? 'checked' : ''}>（編集済み）表示</label>
        <label>スレッド返信数 <input type="number" min="0" data-f="replies" value="${msg.replies || 0}"></label>
      </div>`;

    card.addEventListener('input', (evt) => {
      const f = evt.target.dataset.f;

      if (!f) {
        return;
      }

      if (f === 'edited') {
        msg[f] = evt.target.checked;
      } else if (f === 'replies') {
        msg[f] = parseInt(evt.target.value, 10) || 0;
      } else {
        msg[f] = evt.target.value;
      }

      update();
    });
    card.querySelector('[data-act="del"]').addEventListener('click', () => {
      state.messages.splice(i, 1);
      update(true);
    });
    card.querySelector('[data-act="up"]').addEventListener('click', () => {
      if (i === 0) {
        return;
      }

      [state.messages[i - 1], state.messages[i]] = [state.messages[i], state.messages[i - 1]];
      update(true);
    });
    card.querySelector('[data-act="down"]').addEventListener('click', () => {
      if (i === state.messages.length - 1) {
        return;
      }

      [state.messages[i + 1], state.messages[i]] = [state.messages[i], state.messages[i + 1]];
      update(true);
    });
    card.querySelector('[data-act="dup"]').addEventListener('click', () => {
      state.messages.splice(i + 1, 0, Object.assign({}, msg, { id: uid() }));
      update(true);
    });
    msgListEl.appendChild(card);
  });
}

const inChannel = document.getElementById('in-channel');
const inTopic = document.getElementById('in-topic');
const inTheme = document.getElementById('in-theme');
const inScale = document.getElementById('in-scale');
const exportSizeInfo = document.getElementById('export-size-info');
const inWidth = document.getElementById('in-width');
const inHeader = document.getElementById('in-header');
const widthVal = document.getElementById('width-val');

function syncGlobalInputs() {
  const setVal = (el, v) => {
    if (el.value !== v) {
      el.value = v;
    }
  };

  setVal(inChannel, state.channel);
  setVal(inTopic, state.topic);
  setVal(inTheme, state.theme);
  setVal(inScale, String(state.exportScale));
  setVal(inWidth, String(state.width));
  setVal(inHeader, state.showHeader ? 'show' : 'hide');
  widthVal.textContent = state.width + 'px';
  exportSizeInfo.textContent = '= ' + Math.round(state.width * state.exportScale) + 'px幅';
}

inChannel.addEventListener('input', () => {
  state.channel = inChannel.value;
  update();
});
inTopic.addEventListener('input', () => {
  state.topic = inTopic.value;
  update();
});
inTheme.addEventListener('change', () => {
  state.theme = inTheme.value;
  update();
});
inScale.addEventListener('change', () => {
  state.exportScale = +inScale.value;
  update();
  avatarsReady = refreshAvatars(true);
});
inHeader.addEventListener('change', () => {
  state.showHeader = inHeader.value === 'show';
  update();
});
inWidth.addEventListener('input', () => {
  state.width = +inWidth.value;
  update();
});

document.getElementById('btn-add-user').addEventListener('click', () => {
  state.users.push({
    id: uid(),
    name: 'メンバー' + (state.users.length + 1),
    color: AVATAR_COLORS[state.users.length % AVATAR_COLORS.length],
    emoji: '',
    img: null,
    imgDisp: null,
    pixel: false,
  });
  update(true);
});

document.getElementById('btn-add-msg').addEventListener('click', () => {
  if (!state.users.length) {
    alert('先にメンバーを追加してください');

    return;
  }

  const last = state.messages[state.messages.length - 1];

  state.messages.push({
    id: uid(),
    userId: last ? last.userId : state.users[0].id,
    time: last ? last.time : '10:00',
    text: '',
    reactions: '',
    edited: false,
    replies: 0,
    divider: '',
  });
  update(true);

  const cards = msgListEl.querySelectorAll('.msg-card textarea');

  if (cards.length) {
    cards[cards.length - 1].focus();
  }
});

document.getElementById('btn-sample').addEventListener('click', () => {
  if (!confirm('現在の内容を破棄してサンプルを読み込みますか？')) {
    return;
  }

  state = sampleState();
  update(true);
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (!confirm('すべての内容をクリアしますか？')) {
    return;
  }

  state = defaultState();
  update(true);
});

document.getElementById('btn-export-json').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, jsonReplacer, 2)], { type: 'application/json' });

  downloadBlob(blob, 'talkshot-' + fileStamp() + '.json');
});

const fileImport = document.getElementById('file-import');

document.getElementById('btn-import').addEventListener('click', () => fileImport.click());
fileImport.addEventListener('change', () => {
  const file = fileImport.files[0];

  if (!file) {
    return;
  }

  file.text().then((text) => {
    state = normalizeState(JSON.parse(text));
    update(true);
    avatarsReady = refreshAvatars(false);
  }).catch((e) => {
    alert('JSONの読み込みに失敗しました: ' + e.message);
  }).finally(() => {
    fileImport.value = '';
  });
});

function supportsDrawElement() {
  return typeof CanvasRenderingContext2D.prototype.drawElementImage === 'function';
}

function prepareExportClone(node) {
  const clone = node.cloneNode(true);

  clone.style.boxShadow = 'none';
  clone.style.margin = '0';

  return clone;
}

// 汚染キャンバスだとSecurityErrorを投げる。ここで検出してフォールバックさせる
function assertNotTainted(ctx) {
  ctx.getImageData(0, 0, 1, 1);
}

async function renderViaElement(node, scale) {
  const w = node.offsetWidth;
  const h = node.offsetHeight;
  const canvas = document.createElement('canvas');

  canvas.setAttribute('layoutsubtree', '');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.style.cssText = 'position:fixed;left:0;top:0;opacity:0.01;pointer-events:none';

  const clone = prepareExportClone(node);

  canvas.appendChild(clone);
  document.body.appendChild(canvas);

  try {
    const ctx = canvas.getContext('2d');

    let lastErr = null;

    for (let i = 0; i < 30; i++) {
      await new Promise((r) => requestAnimationFrame(r));

      try {
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.drawElementImage(clone, 0, 0);
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
      }
    }

    if (lastErr) {
      throw lastErr;
    }

    assertNotTainted(ctx);

    return canvas;
  } finally {
    canvas.remove();
  }
}

function collectPageCSS() {
  let out = '';

  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) {
        out += rule.cssText + '\n';
      }
    } catch (e) {
    }
  }

  return out;
}

function renderViaSVG(node, scale) {
  return new Promise((resolve, reject) => {
    const w = node.offsetWidth;
    const h = node.offsetHeight;
    const clone = prepareExportClone(node);
    const xhtml = new XMLSerializer().serializeToString(clone);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
      `<foreignObject width="100%" height="100%">` +
      `<div xmlns="http://www.w3.org/1999/xhtml"><style><![CDATA[${collectPageCSS()}]]></style>${xhtml}</div>` +
      `</foreignObject></svg>`;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();

    img.addEventListener('load', () => {
      try {
        const { canvas, ctx } = makeSmoothCanvas(w * scale, h * scale);

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        assertNotTainted(ctx);
        resolve(canvas);
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    });
    img.addEventListener('error', () => {
      URL.revokeObjectURL(url);
      reject(new Error('SVG render failed'));
    });
    img.src = url;
  });
}

async function exportChatCanvas() {
  const scale = state.exportScale;

  if (supportsDrawElement()) {
    try {
      return await renderViaElement(chatEl, scale);
    } catch (e) {
      console.warn('drawElementImage方式に失敗、SVG方式にフォールバック:', e);
    }
  }

  return renderViaSVG(chatEl, scale);
}

document.getElementById('btn-export-png').addEventListener('click', async () => {
  const btn = document.getElementById('btn-export-png');

  btn.disabled = true;
  btn.textContent = '書き出し中…';

  try {
    await avatarsReady;

    const canvas = await exportChatCanvas();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

    if (!blob) {
      throw new Error('画像が大きすぎる可能性があります。書き出し倍率か幅を下げてお試しください。');
    }

    downloadBlob(blob, 'talkshot-' + fileStamp() + '.png');
  } catch (e) {
    alert('書き出しに失敗しました: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'PNG書き出し';
  }
});

function downloadBlob(blob, filename) {
  const a = document.createElement('a');

  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function fileStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');

  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function update(rebuildEditor) {
  if (rebuildEditor) {
    renderUserEditor();
    renderMsgEditor();
  }

  syncGlobalInputs();
  renderPreview();
  save();
}

state = load();
update(true);
avatarsReady = refreshAvatars(false);

if (AUTOTEST) {
  state = sampleState();

  const makeTestImage = (size) => {
    const c = document.createElement('canvas');

    c.width = size;
    c.height = size;

    const ctx = c.getContext('2d');
    const u = size / 24;

    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(5 * u, 7 * u, 4 * u, 4 * u);
    ctx.fillRect(15 * u, 7 * u, 4 * u, 4 * u);
    ctx.fillRect(5 * u, 15 * u, 14 * u, 3 * u);

    if (size >= 256) {
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;

      for (let i = 1; i < 12; i++) {
        ctx.beginPath();
        ctx.moveTo(i * size / 12, size * 0.86);
        ctx.lineTo(i * size / 12, size * 0.95);
        ctx.stroke();
      }
    }

    return c.toDataURL('image/png');
  };

  const tinyImg = makeTestImage(24);
  const bigImg = makeTestImage(512);

  deriveAvatar(tinyImg, true).then((tinyPixel) => {
    state.users.push(
      { id: 't1', name: '小画像・通常', color: '#888888', emoji: '', img: tinyImg, pixel: false, imgDisp: null },
      { id: 't2', name: '小画像・くっきり', color: '#888888', emoji: '', img: tinyImg, pixel: true, imgDisp: tinyPixel },
      { id: 't3', name: '大画像512px', color: '#888888', emoji: '', img: bigImg, pixel: false, imgDisp: null },
    );
    state.messages.push(
      { id: 'tm1', userId: 't1', time: '10:20', text: '24px画像・滑らか補間 🙏', reactions: '👍 3, 🎉 1', edited: false, replies: 0, divider: '' },
      { id: 'tm2', userId: 't2', time: '10:21', text: '24px画像・くっきり表示', reactions: '😺 1', edited: false, replies: 0, divider: '' },
      { id: 'tm3', userId: 't3', time: '10:22', text: '512px画像・ネイティブ縮小（細線が潰れず出るか）', reactions: '🫰 1', edited: false, replies: 0, divider: '' },
    );
    update(true);

    return exportChatCanvas();
  }).then((canvas) => {
    const img = new Image();

    img.src = canvas.toDataURL('image/png');
    img.style.width = canvas.width + 'px';
    document.body.innerHTML = '';
    document.body.style.background = '#ddd';
    document.body.appendChild(img);
  }).catch((e) => {
    document.body.innerHTML = '';

    const pre = document.createElement('pre');

    pre.textContent = 'AUTOTEST FAILED: ' + e;
    pre.style.cssText = 'color:#dc2626;padding:20px;font-size:16px';
    document.body.appendChild(pre);
  });
}
