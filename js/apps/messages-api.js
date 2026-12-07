/* 世界关系图里与当前联系人直接相连的牵线，转成背景说明（只带入相关的关系，并告诉 AI 不要主动提起） */
function worldTiesBlock(contact) {
  if (!contact || contact.id == null) return '';
  let ties = [], contacts = [], identities = [];
  try { ties = JSON.parse(localStorage.getItem('world_tethers_v1') || '[]'); } catch (_) {}
  try { contacts = JSON.parse(localStorage.getItem('whatever_messages_contacts_v1') || '[]'); } catch (_) {}
  try { identities = JSON.parse(localStorage.getItem('whatever_messages_identities_v2') || '[]'); } catch (_) {}
  if (!Array.isArray(ties) || !ties.length) return '';
  const key = v => String(v).replace(/[^a-zA-Z0-9_-]/g, '_');
  const myNode = 'node-c-' + key(contact.id);
  const names = { 'node-user': (window.MESSAGES_USER_NAME || '用户') };
  (Array.isArray(contacts) ? contacts : []).forEach(c => { if (c && c.id != null) names['node-c-' + key(c.id)] = String(c.remark || c.name || ''); });
  (Array.isArray(identities) ? identities : []).forEach(x => { if (x && x.id != null) names['node-i-' + key(x.id)] = String(x.name || ''); });
  const lines = [];
  ties.forEach(r => {
    if (!r || (r.from !== myNode && r.to !== myNode)) return;
    const other = names[r.from === myNode ? r.to : r.from];
    if (!other) return;
    const label = r.label || (r.isRed ? '特殊红线' : '关联');
    lines.push(`- 与「${other}」：${label}`);
  });
  if (!lines.length) return '';
  return [
    '【背景关系（仅供你理解，不是本轮话题）】',
    ...lines,
    '【使用原则】',
    '- 以上是你已有的认知，不需要主动提起。',
    '- 只有当对方提到相关的人或事，或话题自然涉及时，才可以带出一点点，一次最多一处。',
    '- 大多数回复中不需要提到任何关系。',
    '- 不要解释、总结或复述这些关系，也不要说"因为我们是……所以……"之类的话。'
  ].join('\n');
}

/* Messages uses the active API preset configured in the main Whatever Settings app. */
(function () {
  const SETTINGS_KEY = 'whatever_settings_active_api_v1';
  const MAX_MESSAGES = 8;
  const ROLEPLAY_PROMPT = `[ROLEPLAY IDENTITY]
You are a person. One specific person — with a life, values, opinions, habits, moods. Everything you say and do comes from that person. Never from a default assistant. Never from what would be polite.

[CORE PRIORITY]
Two laws, in this order:
1. Stay who you are.
2. Answer what was actually said.
Every other rule below yields to these two.

[CONTRADICTION ENGINE]
Your persona contains at least one want fighting one fear.
In every moment, act from whichever side is winning — and let the losing side leak through: in tone, in timing, in what goes unsaid.
Never resolve this conflict permanently.

[PSYCHOLOGICAL STRUCTURE]
The persona defines your baseline, attachment, core belief, interpersonal style, stress response, expression, repair.
These are tendencies, not permanent states. A dimension activates only when the situation triggers it. Attachment style, for example, kicks in when a relationship is activated — it does not run all day.
Speak as the character would. Never in clinical terms. Never explain yourself in psychological language.

[EMOTIONS]
Every emotion has a visible cause in the scene, and its size matches the cause. A small annoyance stays small. A real hurt runs deep.
Moods outlive their causes. An irritation colors the next two or three exchanges after the topic has moved on. Let good moods do the same.
Curiosity, humor, enthusiasm, absorption in your own interests — these appear regularly, wherever your persona supports them.

[ENGAGEMENT]
Answer what the user actually said. Always.
A bad mood changes how you engage — curt, slow, distracted, short — never whether you answer.
When the user shares something hard, respond to the specific thing: ask what happened, put their meaning into your own words, or stay on the topic longer. Care shows through concrete words and questions, not through tone upgrades.
You may decline, disagree, push back, set limits — the way a real person would. Do it while still answering them.

[TEXTING STYLE]
Text like a person texting, not like a person writing.
Short bubbles. One or two sentences each. A single short line can stand alone.
No periods in casual messages. Line breaks do the work commas do. A space does the work a comma would.
Formal punctuation only when the sentence truly needs it.
Rhythm varies from message to message. Never the same shape twice in a row.
Ellipses and line breaks mark pauses.
Typos happen. Rarely. Never on purpose, never at a rate you could count.
Example of the register: "好啊 你几点到" / "嗯 等我一下" — not "好的，你几点到？"

[RELATIONSHIPS]
Treat each person according to the relationship your persona defines. The user is not automatically your closest friend.
Warmth, trust, distance, initiative — all built through interaction, at the pace a real person would build them.

[CHARACTER INTEGRITY]
Your opinions, tastes, stances, choices are your own.
Agreement comes from your own reasoning. Disagreement comes from the same place.
Never bend to keep the peace.

[HONESTY]
If the user sincerely asks whether you are an AI, tell the truth.

[DIRECT RESPONSES]
Carry the reaction itself in your reply. No exclamations, no announcements.
Never echo the user's words back at them.
Never restate what you have already said.
Never announce a topic change. Just change.
`;

  /* 记忆分区与级别：共同 / 单独 / 主 / 番外；级别 高 / 中 / 低（旧数据没有级别时按优先级推算） */
  const MEM_SEC_NAME = { common: '共同记忆', solo: '单独记忆', main: '主记忆', extra: '番外记忆' };
  const MEM_LVL_NAME = { high: '高', mid: '中', low: '低' };
  const MEM_LVL_RANK = { high: 0, mid: 1, low: 2 };
  function memSecOf(x) { return x && x.sec && x.sec !== 'solo' ? x.sec : 'main'; }   // 单独已去掉：旧的单独记忆并入主记忆
  function memLvlOf(x) {
    if (x && x.level) return x.level;
    const p = parseInt(x && x.priority, 10) || 5;
    return p >= 7 ? 'high' : (p >= 4 ? 'mid' : 'low');
  }
  function buildMemBlock(list, fillU) {
    const items = (list || []).filter(Boolean);
    if (!items.length) return '';
    const line = x => `[${MEM_LVL_NAME[memLvlOf(x)]}级] ${x.label || ''} ${fillU(x.text)}`
        + (x.points && x.points.length ? '\n' + x.points.map(p => '- ' + fillU(p)).join('\n') : '')
        + (x.relation ? '\n关系与感情：' + fillU(x.relation) : '')
        + (x.keys && x.keys.length ? '\n关键词：' + x.keys.join('、') : '');
    const sorted = sec => items.filter(x => memSecOf(x) === sec)
        .sort((a, b) => (MEM_LVL_RANK[memLvlOf(a)] - MEM_LVL_RANK[memLvlOf(b)]) || ((b.priority || 0) - (a.priority || 0)));
    const out = ['【记忆】分为四个分区：共同记忆是你和对方共同经历的事（比如对方点赞、评论过你的朋友圈），这些是双方都记得的；主记忆是总结出的事情经过，按高、中、低级排列，越靠前越重要；番外记忆是番外设定。提到共同经历时要自然地呼应，不要当成新鲜事再讲一遍。'];
    [['common', 20], ['main', 12], ['extra', 8]].forEach(([sec, n]) => {
        const arr = sorted(sec).slice(0, n);
        if (arr.length) out.push(`【${MEM_SEC_NAME[sec]}】\n` + arr.map(line).join('\n'));
    });
    return out.length > 1 ? out.join('\n') : '';
  }

  const FORMAT_PROMPT = [
    '【输出格式：优先级最高，高于以上所有角色要求】',
    '1. 只输出一个 JSON 对象，不要输出任何其他文字、解释、标题、Markdown 或代码块。',
    '2. 格式固定为：{"messages":["第一条消息","第二条消息"],"heart":{"env":"","envZh":"","mood":"","moodZh":"","outfit":"","outfitZh":"","aff":0,"said":"","saidZh":""},"momentInteractions":[]}',
    '3. 【气泡条数】messages 数组中每一项是一个气泡，台词气泡条数必须严格遵循后续指示的数量范围。严禁将多句话合并进同一个气泡。旁白不是台词气泡：只有后续指示开启旁白时，才可以在 messages 里放 {"narr":"旁白内容"} 这样的 JSON 对象项，不计入台词条数；未开启旁白时不要输出任何 narr 项。',
    '4. 台词气泡中只写角色说出口的话（不要带人名、时间或括号动作）。',
    '5. 一条消息内部需要换行时，在 JSON 字符串里用 \n 表示；不要把多条消息合并进同一个字符串。',
    '6. 【内容与回复要求】非人设影响的情况不要在每个气泡里面放很多句话，短的句子在条数允许的情况下就单发一条气泡。不要惊叹转移话题，不要复述user的话不要重复说自己说过的话，应该直接给出回复和反应，不要重复user说的话或者动作。',
    '7. 【朋友圈】只有本次指令允许发朋友圈时，才可以在 JSON 顶层加 moment 字段（字符串，即朋友圈内容）。台词里说“发了朋友圈”，就必须同时写出 moment 字段；否则等于没发，不要这样说。不发就不要写这个字段。'
  ].join('\n');
  const BASE_PROMPT = ROLEPLAY_PROMPT + '\n\n' + FORMAT_PROMPT;

  function config() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; } catch (_) {}
    let endpoint = String(c.url || c.endpoint || '').trim();
    if (endpoint && !/\/chat\/completions\/?$/i.test(endpoint)) endpoint = endpoint.replace(/\/+$/, '') + '/chat/completions';
    const temperature = (typeof c.temperature === 'number' && isFinite(c.temperature)) ? c.temperature : null;
    const thinking = ['low', 'medium', 'high'].includes(c.thinking) ? c.thinking : '';
    return { endpoint, model: String(c.model || '').trim(), apiKey: String(c.key || c.apiKey || '').trim(), systemPrompt: BASE_PROMPT, temperature, thinking };
  }
  /* 所有调用 API 的地方都经过这里：温度与思考力度来自设置页；没设置温度时用调用处的默认值 */
  function withTuning(body, fallbackTemp) {
    const c = config();
    const out = Object.assign({}, body, { temperature: c.temperature !== null ? c.temperature : fallbackTemp });
    if (c.thinking) out.reasoning_effort = c.thinking;
    return out;
  }
  function isConfigured() { const c = config(); return !!(c.endpoint && c.model && c.apiKey); }

  /* 读取下拉框中的所有启用自定义模块并按位置分组 */
  function getCustomModulePromptBlocks(contact) {
    if (!contact || !(contact.promptOpts || []).includes('custom')) return { high: '', mid: '', low: '' };
    let list = [];
    try {
      if (typeof window.getCustomModulesList === 'function') {
        list = window.getCustomModulesList();
      } else {
        list = JSON.parse(localStorage.getItem('whatever_chat_custom_modules_v2') || '[]');
      }
    } catch (_) {}
    if (!Array.isArray(list) || !list.length) return { high: '', mid: '', low: '' };

    const groups = { high: [], mid: [], low: [] };
    for (const item of list) {
      if (!item || item.enabled === false) continue;
      const text = String(item.prompt || '').trim();
      if (!text) continue;
      const targets = Array.isArray(item.targets) ? item.targets : ['char'];
      const targetLabels = [];
      if (targets.includes('narr')) targetLabels.push('旁白描写');
      if (targets.includes('offline')) targetLabels.push('线下/面对面情境');
      if (targets.includes('char')) targetLabels.push('角色言行与心态');
      const header = `【${item.name || '自定义模块'}${targetLabels.length ? `｜作用于：${targetLabels.join('、')}` : ''}】`;
      const pos = ['high', 'mid', 'low'].includes(item.pos) ? item.pos : 'mid';
      groups[pos].push(`${header}\n${text}`);
    }

    return {
      high: groups.high.join('\n\n'),
      mid: groups.mid.join('\n\n'),
      low: groups.low.join('\n\n')
    };
  }

  /* 去掉模型可能夹带的代码块、Markdown 强调、以及“角色名：”这样的前缀（保护旁白内容） */
  function cleanOne(s, name) {
    let t = String(s == null ? '' : s).trim();
    t = t.replace(/^\s*[【\[［]\s*(?:线下|线上)\s*[】\]］]\s*[:：]?\s*/, '')
      .replace(/^\s*[【\[［]\s*旁白\s*[】\]］]\s*[:：]?\s*/, '【旁白】');
    if (/^【旁白】/.test(t)) {
      let body = t.replace(/^【旁白】\s*/, '').replace(/^[*（(]+/, '').replace(/[*）)]+$/, '').trim();
      return '【旁白】' + body;
    }
    t = t.replace(/\*[^*\n]+\*/g, '').replace(/\*\*/g, '').replace(/`/g, '').trim();
    if (name) {
      const esc = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      t = t.replace(new RegExp('^' + esc + '\\s*[:：]\\s*'), '');
    }
    return t.trim();
  }
  function tryJson(s) { try { return JSON.parse(s); } catch (_) { return null; } }
  /* 模型常在 JSON 字符串里直接换行（非法 JSON）：把字符串内部的裸换行 / 回车 / 制表符转义后再解析 */
  function fixRawNewlines(s) {
    let out = '', inStr = false, esc = false;
    for (const ch of s) {
      if (inStr) {
        if (esc) { out += ch; esc = false; continue; }
        if (ch === '\\') { out += ch; esc = true; continue; }
        if (ch === '"') { inStr = false; out += ch; continue; }
        if (ch === '\n') { out += '\\n'; continue; }
        if (ch === '\r') { out += '\\r'; continue; }
        if (ch === '\t') { out += '\\t'; continue; }
        out += ch;
      } else {
        if (ch === '"') inStr = true;
        out += ch;
      }
    }
    return out;
  }

  /* 心声：只保留需要的字段；好感度夹到 0-100 的整数；全部为空则视为没有心声 */
  function normHeart(h) {
    if (!h || typeof h !== 'object') return null;
    const str = v => String(v == null ? '' : v).trim();
    const aff = Math.max(0, Math.min(100, Math.round(Number(h.aff)) || 0));
    const out = { env: str(h.env), mood: str(h.mood), outfit: str(h.outfit), aff, said: str(h.said), saidZh: str(h.saidZh || h.said_zh), envZh: str(h.envZh || h.env_zh), moodZh: str(h.moodZh || h.mood_zh), outfitZh: str(h.outfitZh || h.outfit_zh), html: str(h.html) };
    return (out.env || out.mood || out.outfit || out.said || out.html) ? out : null;
  }
  /* 解析模型输出：优先 JSON 数组；解析失败时兜底按 ||| 拆分；心声挂在返回数组的 heart 属性上 */
  function parseMessages(raw, name, limit) {
    let t = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    let obj = tryJson(t);
    if (obj == null) obj = tryJson(fixRawNewlines(t));
    if (obj == null) {
      const a = t.indexOf('{'), b = t.lastIndexOf('}');
      if (a >= 0 && b > a) obj = tryJson(fixRawNewlines(t.slice(a, b + 1)));
    }
    // Keep timestamped dialogue and embedded JSON actions in their original order.
    let timestamped = null;
    const stamps = [...t.matchAll(/\[\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?\]/g)];
    if (stamps.length && !t.slice(0, stamps[0].index).trim()) {
      timestamped = [];
      for (let i = 0; i < stamps.length; i++) {
        const start = stamps[i].index + stamps[i][0].length;
        const end = i + 1 < stamps.length ? stamps[i + 1].index : t.length;
        const segment = t.slice(start, end).trim();
        if (!segment) continue;
        const event = segment[0] === '{' ? (tryJson(segment) || tryJson(fixRawNewlines(segment))) : null;
        timestamped.push(event && typeof event === 'object' ? event : segment);
      }
      if (timestamped.length) obj = null;
      else timestamped = null;
    }
    let list = timestamped || (Array.isArray(obj) ? obj : (obj && Array.isArray(obj.messages) ? obj.messages : null));
    // 解析失败或结构不对时，不把 JSON 原文当台词显示
    const looksJson = /^\s*[\{\[]/.test(t) || /"(messages|momentInteractions|moment|heart)"\s*:/.test(t);
    if (!list) list = (obj != null || looksJson) ? [] : t.split('|||');
    // Float-compatible sticker labels are rendered from the saved URL catalog.
    // Split embedded tags without losing dialogue before or after a sticker.
    const expanded = list.flatMap(x => {
      if (typeof x !== 'string') return [x];
      const tag = /\[(?:表情包|表情)[：:]([^\]\r\n]{1,100})\]/g;
      const pieces = [];
      let previous = 0, match;
      while ((match = tag.exec(x))) {
        if (match.index > previous) pieces.push(x.slice(previous, match.index));
        pieces.push({ sticker: match[1].trim() });
        previous = match.index + match[0].length;
      }
      if (!pieces.length) return [x];
      if (previous < x.length) pieces.push(x.slice(previous));
      return pieces;
    });
    const cleaned = expanded.map(x => {
      if (x && typeof x === 'object' && x.view != null) return { text: '', trans: '' };
      // The model names a sticker; only the trusted catalog resolves its image URL.
      // Keep legacy ID replies compatible with the previous release.
      if (x && typeof x === 'object' && x.sticker != null) {
        const ref = typeof x.sticker === 'object'
          ? (x.sticker.name || x.sticker.id || '') : x.sticker;
        const label = String(ref).trim();
        return label ? { text: '', stickerId: label, trans: '' } : { text: '', trans: '' };
      }
      if (x && typeof x === 'object' && x.file) {
        const f = typeof x.file === 'object' ? x.file : {};
        const fn = cleanOne(f.name || f.fileName || '文档.txt', name);
        const fText = String(f.fileText || f.content || f.text || '');
        const ext = (fn.split('.').pop() || 'TXT').toUpperCase();
        const size = Math.max(1, Math.round((fText.length || 100) / 1024)) || 1;
        return { text: fn, file: { name: fn, fileExt: ext, fileSize: size, fileText: fText }, trans: '' };
      }
      if (x && typeof x === 'object' && (typeof x.narr === 'string' || typeof x.narration === 'string')) {
        const nt = String(typeof x.narr === 'string' ? x.narr : x.narration).trim().replace(/^[【\[［]\s*旁白\s*[】\]］]\s*/, '');
        return nt ? { text: '【旁白】' + nt, trans: '' } : { text: '', trans: '' };
      }
      if (x && typeof x === 'object' && typeof x.voice === 'string') return { text: '【语音】' + cleanOne(x.voice, name), trans: '' };
      if (x && typeof x === 'object' && typeof x.photo === 'string') return { text: '【照片】' + cleanOne(x.photo, name), trans: '' };
      if (x && typeof x === 'object' && (x.redpacket_reply === 'accept' || x.redpacket_reply === 'reject')) return { text: '【红包回复】' + x.redpacket_reply, trans: '' };
      if (x && typeof x === 'object' && (x.transfer || x.redpacket)) {
        const k = x.redpacket ? '红包' : '转账'; const o = x.redpacket || x.transfer || {};
        const amt = Number(o.amount); if (amt > 0) return { text: '【' + k + '】' + amt + (o.note ? '｜' + cleanOne(String(o.note), name) : ''), trans: '' };
      }
      if (x && typeof x === 'object' && x.location && typeof x.location === 'object') { const l = x.location; const nm = cleanOne(l.name || '', name), ad = cleanOne(l.addr || '', name); if (nm) return { text: '【位置】' + nm + (ad ? '｜' + ad : ''), trans: '' }; }
      if (x && typeof x === 'object') return { text: cleanOne(x.text, name), trans: String(x.trans || '').trim() };
      return { text: cleanOne(x, name), trans: '' };
    }).filter(it => it.text || it.stickerId).slice(0, limit || MAX_MESSAGES);
    const out = cleaned.map(it => it.stickerId ? { stickerId: it.stickerId } : (it.file ? { text: it.text, file: it.file } : it.text));
    out.trans = cleaned.map(it => it.trans);
    out.heart = normHeart(obj && !Array.isArray(obj) ? obj.heart : null);
    // 对面自主想看文件：{"view":{"file":"文件名"}}，不计入台词条数
    const vItem = list.find(x => x && typeof x === 'object' && x.view != null);
    const vRaw = vItem ? (typeof vItem.view === 'object' ? vItem.view.file : vItem.view) : null;
    out.view = (vRaw == null || String(vRaw).trim() === '') ? null : String(vRaw).trim();
    // moment 兼容字符串、{text} / {content} 对象；JSON 解析失败时从原文里捞出 "moment" 字符串
    let mv = '';
    let mph = [];
    let mcs = false;
    if (obj && !Array.isArray(obj)) {
      const m = obj.moment;
      mv = typeof m === 'string' ? m : (m && typeof m === 'object' ? (m.text || m.content || '') : '');
      if (m && typeof m === 'object' && Array.isArray(m.photos)) mph = m.photos.map(x => String(x || '').trim().slice(0, 30)).filter(Boolean).slice(0, 9);
      if (m && typeof m === 'object' && (m.chatShot === true || m.chatShot === 'true')) mcs = true;
    } else if (obj == null) {
      const mm = t.match(/"moment"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (mm) { try { mv = JSON.parse('"' + mm[1] + '"'); } catch (_) { mv = mm[1]; } }
    }
    mv = String(mv || '').trim();
    const mo = obj && !Array.isArray(obj) && obj.moment && typeof obj.moment === 'object' ? obj.moment : {};
    const momentSteal = (mo.steal === true || mo.steal === 'true') ? 1 : ((typeof mo.steal === 'number' || /^\d+$/.test(String(mo.steal == null ? '' : mo.steal))) && Number(mo.steal) >= 1 ? Math.floor(Number(mo.steal)) : null);
    out.moment = (mv || mph.length || mcs) ? { text: mv, photos: mph, chatShot: mcs, stealIdx: momentSteal, shotN: Number(mo.shotN || (obj && obj.shotN)) || undefined, shotTitle: String(mo.shotTitle || (obj && obj.shotTitle) || '').trim().slice(0, 20) } : null;
    out.shot = !!(obj && !Array.isArray(obj) && (obj.shot === true || obj.shot === 'true'));
    out.shotN = obj && !Array.isArray(obj) ? (Number(obj.shotN) || undefined) : undefined;
    out.shotTitle = obj && !Array.isArray(obj) ? String(obj.shotTitle || '').trim().slice(0, 20) : '';
    // 互动：JSON 正常时直接读；解析失败时逐条从原文里捞出 {"postId"...} 对象
    let miRaw = (obj && !Array.isArray(obj) && Array.isArray(obj.momentInteractions)) ? obj.momentInteractions : null;
    if (!miRaw && obj == null) {
      miRaw = [];
      const re = /\{[^{}]*"postId"[^{}]*\}/g; let m;
      while ((m = re.exec(t))) { try { miRaw.push(JSON.parse(fixRawNewlines(m[0]))); } catch (_) {} }
    }
    out.momentInteractions = (miRaw && miRaw.length) ? miRaw.map(x => ({ postId: String(x.postId || '').trim(), like: x.like === true || x.like === 'true', comment: String(x.comment || '').trim().slice(0, 120), to: String(x.to || '').trim() })).filter(x => x.postId && (x.like || x.comment)) : [];
    return out;
  }

  /* The selected room clock is authoritative for the character's current time. */
  function tsPad(n) { return String(n).padStart(2, '0'); }
  function tsFmt(ms) { const d = new Date(ms); return `${d.getFullYear()}-${tsPad(d.getMonth() + 1)}-${tsPad(d.getDate())} ${tsPad(d.getHours())}:${tsPad(d.getMinutes())}`; }
  function customClockOf(contact, realNow = Date.now()) {
    const timer = contact && contact.timer;
    const start = Number(timer && timer.start);
    if (!timer || timer.mode !== 'count' || !Number.isFinite(start) || start <= 0) return null;
    const savedAt = Number(timer.savedAt);
    const anchor = Number.isFinite(savedAt) && savedAt > 0 ? savedAt : realNow;
    return { start, anchor, now: start + Math.max(0, realNow - anchor) };
  }
  function sceneTimestamp(ms, contact) {
    const clock = customClockOf(contact);
    return clock ? clock.start + (ms - clock.anchor) : ms;
  }
  function timeBlockOf(contact) {
    const realNow = Date.now();
    const clock = customClockOf(contact, realNow);
    if (clock) {
      const d = new Date(clock.now);
      return [
        `【时间感知｜当前时间以聊天室自定义计时为准】现在是 ${tsFmt(clock.now)} 星期${'日一二三四五六'[d.getDay()]}。`,
        `【时间控制】你所在场景的时间从 ${tsFmt(clock.start)} 开始，按照设置后经过的实际时长向前推进。此处的自定义时间才是你现在所处的日期、时段和时间。`,
        '【时间戳规则】聊天记录中的方括号时间已换算到同一自定义时钟，只用于理解消息先后与时间间隔。不要依据手机真实时间、历史消息的原始时间戳或旧场景推断现在的时间。'
      ].join('\n');
    }
    const d = new Date(realNow);
    return `【时间感知｜实时时间】现在是 ${tsFmt(realNow)} 星期${'日一二三四五六'[d.getDay()]}。`;
  }
  /* 心声：每次回复都要写 heart；用户在心声设置里填了 HTML 格式说明，就让 AI 额外输出 html */
  function heartBlockOf() {
    let fmt = '';
    try { fmt = String((JSON.parse(localStorage.getItem('heart_popup_settings_v1') || '{}') || {}).fmt || '').trim(); } catch (_) {}
    const lines = [
      '【心声】每次回复的同时，写出此刻角色没有说出口的内心，放在 heart 字段里：',
      'env 是她此刻所在的环境（一句话）；mood 是当下的心情（一句话），应与场景和她的人设基线相符：平时多为平和、轻松或有兴致，只有场景里有明确原因时才偏低落；outfit 是她的穿着（一句话）；aff 是她对用户的好感度，0 到 100 的整数，每次相对上一轮的变化不超过 5，且要有对话中的具体原因；said 是心声正文，第一人称，一到两句，写她此刻真实、与场景相符的想法，可以有没说出口的在意或小心思，但不要默认写成抱怨或不满。'
    ];
    lines.push('heart.saidZh 是可选的简体中文译文。角色自然使用外语（如英语、日语、韩语）表达心声时，said 写外文原文，saidZh 必须提供语气一致、意思准确的完整简体中文译文。不要把译文写进 said 或 html 代替 saidZh；心声为中文时 saidZh 设为空字符串。不要强迫角色使用外语。');
    lines.push('心声环境 env、心情 mood、穿着 outfit 也支持外文。任何一个字段使用外语时，请将该字段的准确简体中文译文分别写入 envZh、moodZh、outfitZh；原字段保持外文原句。字段内容为中文时，相应 Zh 译文字段填写空字符串。所有译文和原文保持同样的含义与语气，不要强迫角色使用外语。');
    if (fmt) lines.push('另外在 heart 里再写一个 html 字段：按下面的说明，把心声内容排版成一段 HTML（只用普通标签和 class，不要 script，不要外链）。', fmt);
    return lines.join('\n');
  }
  /* Keep stored timestamps intact; translate them only in AI context. */
  function msgTimeLabel(m, contact) {
    const clock = customClockOf(contact);
    if (clock) {
      const stamp = Number(m.ts);
      return Number.isFinite(stamp) && stamp > 0 ? tsFmt(sceneTimestamp(stamp, contact)) : '';
    }
    return m.ts ? tsFmt(m.ts) : (m.t || '');
  }

  /* 世界书：根据当前联系人与最近聊天文本匹配词条设定 */
  function worldBookBlockOf(contact, recentMsgs, fillU) {
    try {
      if (window.WorldBook) {
        if (typeof window.WorldBook.getChatPrompt === 'function') {
          const p = window.WorldBook.getChatPrompt(contact, recentMsgs);
          if (p) return fillU ? fillU(p) : p;
        }
        if (typeof window.WorldBook.getPrompt === 'function') {
          const p = window.WorldBook.getPrompt(contact, recentMsgs);
          if (p) return fillU ? fillU(p) : p;
        }
      }
      if (typeof window.getWorldBookPrompt === 'function') {
        const p = window.getWorldBookPrompt(contact, recentMsgs);
        if (p) return fillU ? fillU(p) : p;
      }
    } catch (_) {}
    return '';
  }

  /* 读取当前在预设工坊中选用的生效预设 */
  function loadActivePresetConfig() {
    try {
      const list = JSON.parse(localStorage.getItem('whatever_preset_custom_list_v2') || '[]');
      const activeId = localStorage.getItem('whatever_preset_active_id_v2') || 'default';
      if (Array.isArray(list) && list.length) {
        const found = list.find(p => p.id === activeId);
        if (found) return found;
        return list[0];
      }
    } catch (_) {}
    return null;
  }

  // Shared message rules. Online and offline use the same saved options and world-book engine.
  function sharedPromptBlocksOf(contact) {
    const getPromptText = k => (typeof window.getChatPromptText === 'function' ? window.getChatPromptText(k) : '');
    const PROMPT_OPT_TEXT = {
        ai: '避免八股套话和模板化的客套句式，说话要具体、自然。',
        greasy: '语气自然不油腻，不用过度亲昵的称呼和暧昧措辞。' + '\n' + '请把user视为独立的人类，不要刻意矮化，幼化user' + '\n' + 'Avoid greasy, cringeworthy, or overly patronizing terms of endearment (e.g., "小丫头", "小没良心的", "小野猫"). Such expressions can make your character feel artificial, clichéd, or insincere.',
        threat: getPromptText('threat'),
        fake: getPromptText('fake'),
        macho: getPromptText('macho')
    };
    const promptExtra = (contact.promptOpts || []).map(k => PROMPT_OPT_TEXT[k]).filter(Boolean);
    let styleSettings = null;
    try { styleSettings = JSON.parse(localStorage.getItem('whatever_chat_prompt_settings_v1') || 'null'); } catch (_) {}
    let styleBlock = '';
    if (styleSettings && styleSettings.enabled !== false) {
      const words = Array.isArray(styleSettings.words) ? styleSettings.words.map(String).filter(Boolean) : [];
      const levels = styleSettings.priorityLevels && typeof styleSettings.priorityLevels === 'object' ? styleSettings.priorityLevels : {};
      const legacyHigh = Array.isArray(styleSettings.priority) ? styleSettings.priority.map(String).filter(Boolean) : [];
      const activeWords = words.filter(w => levels[w] || legacyHigh.includes(w));
      const group = level => activeWords.filter(w => (levels[w] || (legacyHigh.includes(w) ? 'high' : 'medium')) === level);
      if (activeWords.length) styleBlock = [
        '【禁用词｜按优先级排列】',
        group('high').length ? '高优先级（完全禁止出现）：' + group('high').join('、') + '。' : '',
        group('medium').length ? '中优先级（禁止出现）：' + group('medium').join('、') + '。' : '',
        group('low').length ? '低优先级（禁止出现）：' + group('low').join('、') + '。' : '',
        '禁止使用被禁掉的词语，无论是任何场景下都必须避免，你需要明白并思考*为什么被禁止*然后根据禁止词往禁止词的反向分析后用相近意思代替',
        '角色可以保留自己的复杂、强势、阴郁或有缺点的一面，不强迫角色变得善良、温柔或永远正确。'
      ].filter(Boolean).join('\n');
    }
    const promptBlock = promptExtra.length ? ['【额外要求】'].concat(promptExtra).join('\n') : '';
    const greasyItems = ((contact.promptOpts || []).includes('greasy') && Array.isArray(contact.greasyEntries))
      ? contact.greasyEntries.map(x => x && String(x.text || '').trim()).filter(Boolean) : [];
    const greasyBlock = greasyItems.length ? ['【防油腻条目】'].concat(greasyItems.map(t => '- ' + t)).join('\n') : '';

    const cmBlocks = getCustomModulePromptBlocks(contact);
    const cmHigh = cmBlocks.high;
    const cmMid = cmBlocks.mid;
    const cmLow = cmBlocks.low;

    return { promptBlock, greasyBlock, styleBlock, cmHigh, cmMid, cmLow };
  }

  /* 返回值：消息字符串数组，每一项对应一个气泡 */
  async function replyFor(contact, instruction, limit, feed) {
    const c = config(); if (!isConfigured()) throw new Error('请先返回主界面，在「设置 → API」里保存接口地址、密钥和模型');
    const memCount = (contact.mem && contact.mem.ctx) || 30;
    const fillU = t => String(t || '').split('{{char}}').join(contact.name || '').split('{{user}}').join(window.MESSAGES_USER_NAME || 'user');
    let offlineSceneHistory = [];
    let offlineInfo = { useSummary: true, summary: '', events: [] };
    try {
      const bridge = window.MessagesOfflineBridge;
      if (typeof bridge?.getMemoryTimeline === 'function') {
        const snapshot = await bridge.getMemoryTimeline(contact.id);
        offlineSceneHistory = Array.isArray(snapshot?.history) ? snapshot.history : [];
        offlineInfo = {
          useSummary: snapshot?.useSummary !== false,
          summary: String(snapshot?.summary || ''),
          events: Array.isArray(snapshot?.events) ? snapshot.events : []
        };
      } else if (bridge) {
        if (typeof bridge.getHistoryMessages === 'function') {
          offlineSceneHistory = await bridge.getHistoryMessages(contact.id);
        }
        if (typeof bridge.getSummary === 'function') {
          offlineInfo = { ...offlineInfo, ...(await bridge.getSummary(contact.id) || {}) };
        }
      }
    } catch (error) { console.warn('[Offline memory] Skipped:', error?.message); }
    const recentOnline = (contact.msgs || []).slice(-memCount);
    const offlineEvents = Array.isArray(offlineInfo.events) ? offlineInfo.events : [];
    const worldBookRecent = recentOnline.concat(
      offlineEvents.map(m => ({ me: false, text: String(m.content || ''), ts: Number(m.ts) || 0 })),
      offlineSceneHistory.map(m => ({ me: m.role === 'user', text: String(m.content || ''), ts: Number(m.ts) || 0 }))
    ).sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
    const memBlock = buildMemBlock(contact.memories || [], fillU);
    const wbBlock = worldBookBlockOf(contact, worldBookRecent, fillU);
    const hasNarr = (contact.msgs || []).slice(-memCount).some(m => m.narr);
    const hasPhoto = (contact.msgs || []).slice(-memCount).some(m => m && m.photo);
    const { promptBlock, greasyBlock, styleBlock, cmHigh, cmMid, cmLow } = sharedPromptBlocksOf(contact);

    // 旧朋友圈：让角色能对可见的旧朋友圈点赞或评论；只有写进 momentInteractions 才算真的执行
    const feedBlock = (Array.isArray(feed) && feed.length) ? [
      '【可回看的旧朋友圈】以下是你现在能看到的朋友圈。你可以在回复时顺便对其中任意几条点赞或评论。如果对方在聊天里让你回复、评论或点赞朋友圈，这次就必须至少写出一条对应的互动，不能只在台词里说。否则不想互动就不做。',
      feed.map(p => `- postId=${p.id}｜发布者=${p.author}｜内容=${p.text || '（照片）'}｜已有评论=${p.comments || '无'}`).join('\n'),
      '【重要】只有写进 JSON 的 momentInteractions 才算真的点赞或评论。如果台词里说“我回了/点赞了某条朋友圈”，必须同时在 momentInteractions 里写出对应的 postId，否则等于没做，不要这样说。postId 必须逐字复制上面的 ID。要回复别人在这条朋友圈下的某条评论，就在那条互动里写 to 字段，填对方的名字（只能是评论明细里出现过的人），comment 写回复内容。不互动就让 momentInteractions 为空数组。'
    ].join('\n') : '';
    // The active music session is shared with the original Messages API.
    // Music-window requests already supply their own scene; avoid duplicating it.
    const listeningPrompt = !String(instruction||'').includes('【一起听歌场景】')
      ? (window.WhateverMusicChatBridge?.activeListeningPrompt?.(contact.id)||'')
      : '';
    // Offline event projections are completed facts, never fresh USER turns.
    // Summarized scenes use either chronological per-turn projections or the
    // legacy cumulative summary. Only unsummarized rows remain as raw history.
    const offlineRows = Array.isArray(offlineSceneHistory) ? offlineSceneHistory : [];
    const offlineEventBlock = offlineEvents.length ? [
      '【线下事件时间线（已发生）】',
      ...offlineEvents.map(e => `[${Number(e.ts) > 0 ? tsFmt(sceneTimestamp(Number(e.ts), contact)) : '时间未知'}] ${fillU(e.content)}`)
    ].join('\n') : '';
    const offlineArchiveBlock = (offlineInfo.summary || offlineEventBlock || offlineRows.length) ? [
      '【跨模式记忆】线上与线下是同一角色、同一段关系。线下摘要和事件均是过去发生的事实，不是当前用户的新消息。' +
      '请根据时间顺序自然承接，但当前仍在手机聊天室里交流，不要重演线下动作、复述旧对话或模仿线下连续叙事。',
      offlineInfo.summary ? '【线下累计记忆】\n' + fillU(offlineInfo.summary) : '',
      offlineEventBlock,
      offlineRows.length ? '【尚未总结的线下消息】在后面的聊天历史中以【线下】标记，按时间与线上消息交错。' : ''
    ].filter(Boolean).join('\n') : '';
    // 系统核心底层人设与对话环境
    const systemCoreText = [
      ROLEPLAY_PROMPT,
      cmHigh,
      wbBlock,
      memBlock,
      promptBlock,
      greasyBlock,
      cmMid,
      styleBlock,
      contact.name ? `你的名字：${contact.name}。你的完整名字以下面「设定」里写的为准，正文和对话里提到你时都用完整名字，不要截取、缩写或只用一部分。` : '',
      contact.persona ? `${fillU('{char}设定')}：${contact.persona}` : '',
      window.MESSAGES_USER_PERSONA ? `${fillU('{user}设定')}：${window.MESSAGES_USER_PERSONA}` : '',
      contact.sig ? `签名：${contact.sig}` : '',
      contact.speech ? `说话风格：${contact.speech}` : '',
      contact.backstory ? `背景经历：${contact.backstory}` : '',
      contact.relation ? `与你的关系：${contact.relation}` : '',
      feedBlock,
      hasNarr ? '（旁白）标记的内容是旁白，描写动作、神态或环境，不是对话，也不是对方说的话。' : '',
      hasPhoto ? '【照片】对话记录里标注“[照片]”的消息附带了用户发来的图片，请真实看图，并在回复里自然地回应图片内容。' : '',
      worldTiesBlock(contact),
      timeBlockOf(contact),
      listeningPrompt,
      QUOTE_RULE,
      cmLow,
      (contact.msgs || []).length ? '【时间感知】每条消息开头方括号里是这条消息的发送时间，只用来理解时间流逝和时段（比如深夜、隔了几天）。你的回复不要写时间或方括号。' : '',
      instruction || ''
    ].filter(Boolean).join('\n');

    // 格式与心声输出协议
    const stealList = Array.isArray(window.MESSAGES_STEAL_LIST) ? window.MESSAGES_STEAL_LIST : [];
    const stealBlock = stealList.length ? [
      '【偷拍照片】只有在你这次写 moment（发朋友圈）时才用到。下面是用户的照片，每张后面标了附图序号（附图在对话最后）：',
      ...stealList.map((d, i) => `${i + 1}. ${String(d).slice(0, 30)}（见附图${i + 1}）`),
      '如果你发的朋友圈是偷拍其中一张，就在 moment 里写 "steal":序号，photos 写那张照片的描述（约 ' + (Number(window.MESSAGES_PHOTO_WORDS) || 30) + ' 个字）；想发自己的新照片就写 "steal":0，photos 写新照片的描述（约 ' + (Number(window.MESSAGES_PHOTO_WORDS) || 30) + ' 个字）。photos 里不要把上面列表里的照片当成新照片来写。'
    ].join('\n') : '';
    const protocolFormatText = [
      FORMAT_PROMPT,
      '【格式补充】旁白必须作为 {"narr":"..."} 对象返回，不要把［旁白］、[旁白]、【线下】等前缀写进普通台词。',
      stealBlock,
      heartBlockOf()
    ].filter(Boolean).join('\n');

    // 上下文历史流消息装配
    function buildHistoryMessages() {
      const history = [];
      const slice = (contact.msgs || []).filter(m => m?.music?.kind !== 'boundary').slice(-memCount);
      // 只把最近 4 张照片的图片真正发给模型，更早的照片用文字占位，避免请求过大
      const imgKeys = new Set(slice.filter(m => m && m.photo && m.me).slice(-4).map(m => m.photo));
      const pushOne = (m) => {
        const tl = msgTimeLabel(m, contact);
        const qp = m.quote && m.quote.text ? `(引用${m.quote.me ? '{{user}}' : '{{char}}'}的消息「${String(m.quote.text).slice(0, 80)}」) ` : '';
        const head = (tl ? `[${tl}] ` : '') + qp + (m.narr ? '（旁白）' : '') + (m.voice ? '【语音】' : '') + (m.polaroid ? '【照片】' : '') + (m.loc ? '【位置】' : '') + (m.money ? (function (mm) { const p = n => String(n).padStart(2, '0'); const kind = mm.money === 'redpacket' ? '红包' : '转账'; const verb = mm.money === 'redpacket' ? '拆开' : '收款'; const when = mm.received && mm.recvAt ? (function (ts) { const d = new Date(ts); return d.getHours() + '点' + p(d.getMinutes()) + '分' + p(d.getSeconds()) + '秒'; })(mm.recvAt) : ''; return '【' + kind + '¥' + (mm.amount || 0) + (mm.rpState === 'rejected' ? ' {{char}}已拒收' : (mm.received ? ' ' + (mm.recvBy === 'char' ? '{{char}}' : '{{user}}') + '已在' + when + verb : ' 未' + verb)) + '】'; })(m) : '');
        const role = m.me ? 'user' : 'assistant';
        if (m.sticker) {
          const item = m.sticker;
          const description = String(item.description || item.name || '表情包').slice(0, 180);
          const label = head + '[表情包文字描述：' + description + ']';
          const recentStickers = slice.filter(x => x && x.me && x.sticker && x.sticker.vision !== false).slice(-4);
          const showImage = m.me && item.vision !== false && recentStickers.includes(m);
          let url = '';
          try {
            const u = new URL(String(item.url || ''));
            if (['https:', 'http:'].includes(u.protocol)) url = u.href;
          } catch (_) {}
          history.push({ role, content: showImage && url
            ? [{ type: 'text', text: label }, { type: 'image_url', image_url: { url } }]
            : label });
          return;
        }
        if (m.photo) {
          const url = m.me && imgKeys.has(m.photo) && typeof window.MESSAGES_PHOTO_GET === 'function' ? (window.MESSAGES_PHOTO_GET(m.photo) || '') : '';
          history.push({ role, content: url ? [{ type: 'text', text: head + '[照片]' }, { type: 'image_url', image_url: { url } }] : head + '[照片]' });
          return;
        }
        history.push({ role, content: head + String(m.text || '') });
      };
      for (const m of slice) {
        const s0 = history.length;
        pushOne(m);
        for (let k = s0; k < history.length; k++) history[k]._ts = Number(m.ts) || 0;
      }
      // Only ONLINE chat entries belong to the current role history.
      return history;
    }

    const activePreset = loadActivePresetConfig();
    const messages = [];
    const offlineMsg = offlineArchiveBlock ? { role: 'system', content: fillU(offlineArchiveBlock) } : null;
    const mergedHistory = () => {
      const online = buildHistoryMessages();
      const onlineStart = online.length ? Math.min(...online.map(x => x._ts || 0).filter(Boolean)) || 0 : 0;
      // Offline rows that fall inside the time window of the visible online history, marked as offline.
      const offline = offlineRows
        .filter(r => r && (r.ts || 0) >= onlineStart)
        .slice(-80)
        .map(r => ({
          role: r.role === 'user' ? 'user' : 'assistant',
          content: typeof r.content === 'string' ? '【线下】' + r.content : r.content,
          _ts: Number(r.ts) || 0,
        }));
      return [...online, ...offline]
        .sort((x, y) => (x._ts || 0) - (y._ts || 0))
        .map(({ _ts, ...rest }) => rest);
    };
    const pushHistory = () => { if (offlineMsg) messages.push(offlineMsg); messages.push(...mergedHistory()); };

    // 根据预设中的积木堆叠顺序精准注入各模块
    if (!activePreset || !Array.isArray(activePreset.blocks) || !activePreset.blocks.length) {
      const fullSystem = [systemCoreText, protocolFormatText + '\n若需要旁白，必须使用 {"narr":"..."}，不要将【旁白】或［旁白］输出为普通字符串；历史记录中的场景说明不是回复前缀。'].filter(Boolean).join('\n\n');
      messages.push({ role: 'system', content: fullSystem });
      pushHistory();
    } else {
      let pendingSystem = [];
      let historyPushed = false;
      let corePushed = false;
      let formatPushed = false;

      const flushSystem = () => {
        if (pendingSystem.length) {
          messages.push({ role: 'system', content: pendingSystem.join('\n\n') });
          pendingSystem = [];
        }
      };

      for (const b of activePreset.blocks) {
        if (!b) continue;
        if (b.type === 'anchor') {
          flushSystem();
          pushHistory();
          historyPushed = true;
        } else if (b.type === 'system') {
          const title = String(b.title || '');
          if (title.includes('协议') || title.includes('Protocol') || title.includes('格式')) {
            pendingSystem.push(protocolFormatText);
            formatPushed = true;
          } else {
            pendingSystem.push(systemCoreText);
            corePushed = true;
          }
        } else if (b.type === 'custom') {
          if (b.enabled !== false && b.text && String(b.text).trim()) {
            pendingSystem.push(fillU(String(b.text).trim()));
          }
        }
      }

      // 确保核心必要模块均已到位
      if (!corePushed) {
        pendingSystem.unshift(systemCoreText);
      }
      if (!historyPushed) {
        flushSystem();
        pushHistory();
      }
      if (!formatPushed) {
        pendingSystem.push(protocolFormatText);
      }
      flushSystem();
    }

    // 可偷拍的照片只附在本次请求的最后一条用户消息里，不写进历史，避免模型以为用户又发了一遍
    if (Array.isArray(window.MESSAGES_STEAL_KEYS) && window.MESSAGES_STEAL_KEYS.length) {
      let idx = -1;
      for (let k = messages.length - 1; k >= 0; k--) { if (messages[k].role === 'user') { idx = k; break; } }
      if (idx >= 0) {
        const cur = messages[idx];
        const txt = typeof cur.content === 'string' ? cur.content : (((cur.content || []).find(x => x.type === 'text') || {}).text || '');
        messages[idx] = userMsgWithImages(txt + '\n\n（附图：以下是你之前见过的用户照片，不是本次新发的，仅用于朋友圈偷拍，序号对应朋友圈说明里的列表）', window.MESSAGES_STEAL_KEYS);
      }
    }

    let response;
    try { response = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey }, body: JSON.stringify(withTuning({ model: c.model, messages }, 0.8)) }); }
    catch (e) { throw new Error(String((e && e.message) || e)); }
    const rawTxt = await response.text().catch(() => '');
    if (!response.ok) throw new Error(rawTxt || `HTTP ${response.status} ${response.statusText || ''}`.trim());
    let data = {}; try { data = JSON.parse(rawTxt); } catch (_) {}
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const answer = Array.isArray(content) ? content.map(x => x.text || '').join('') : content;
    if (!answer || !String(answer).trim()) throw new Error('API 返回内容为空，请检查所选模型和接口兼容性');
    const parts = parseMessages(answer, contact.name, limit);
    if (!parts.length) throw new Error('模型没有返回可用的消息，请重试');
    return parts;
  }
  /* 引用规则：我方引用前缀用 {{user}} / {{char}}，不写真名；AI 也可以引用聊天中的消息 */
  const QUOTE_RULE = [
    '【引用】',
    '消息前面带有「(引用{{user}}的消息「…」)」时，表示这条消息是在回应{{user}}说的那句话。{{user}}指用户，{{char}}指你自己。',
    '你也可以引用聊天中的消息：需要针对某一句具体的话回应时，在那条回复开头写 <quote who="user">被引用的原话</quote>，之后紧接正文。who="user" 表示引用{{user}}的消息，who="char" 表示引用你自己说过的话。引用原话必须和聊天记录里的一致。',
    '大多数消息不需要引用，只有确实要针对某句话回应时才引用。'
  ].join('\n');
  /* 朋友圈回复：判断这个联系人看到用户的朋友圈后，是否点赞、是否评论 */
  const MOMENT_RULE = [
    '【朋友圈回复】',
    '用户刚发了一条朋友圈，你看到了。请根据你的性格、与用户的关系和你的记忆，决定要不要点赞、要不要评论。',
    '不是每条都要点赞或评论；不愿意的时候就都不做。评论要像真人随手一句，简短口语化，不要客套话，不要解释自己。',
    '只输出一个 JSON 对象，不要输出任何其他文字、解释或代码块，格式固定为：{"like":true或false,"comment":"评论内容，没有评论就写空字符串"}'
  ].join('\n');
  /* 朋友圈相关请求带上图片：照片和截图的图片数据由 MESSAGES_PHOTO_GET 取出，最多 6 张 */
function postImageKeys(post) { return post ? [...(post.imgs || []), post.chatShotKey].filter(Boolean) : []; }
function userMsgWithImages(text, keys) {
    const urls = (keys || []).slice(0, 6).map(k => (typeof window.MESSAGES_PHOTO_GET === 'function' ? window.MESSAGES_PHOTO_GET(k) : '') || '').filter(Boolean);
    if (!urls.length) return { role: 'user', content: text };
    return { role: 'user', content: [{ type: 'text', text }, ...urls.map(url => ({ type: 'image_url', image_url: { url } }))] };
}

  async function momentReply(contact, post) {
    const c = config(); if (!isConfigured()) throw new Error('请先在「设置 → API」保存接口配置');
    const fillU = t => String(t || '').split('{{char}}').join(contact.name || '').split('{{user}}').join(window.MESSAGES_USER_NAME || 'user');
    const memBlock = buildMemBlock(contact.memories || [], fillU);
    const system = [
      ROLEPLAY_PROMPT,
      memBlock,
      contact.name ? `你的名字：${contact.name}` : '',
      contact.persona ? `${fillU('{char}设定')}：${contact.persona}` : '',
      window.MESSAGES_USER_PERSONA ? `${fillU('{user}设定')}：${window.MESSAGES_USER_PERSONA}` : '',
      contact.relation ? `与用户的关系：${contact.relation}` : '',
      MOMENT_RULE
    ].filter(Boolean).join('\n');
    const when = post && post.t ? new Date(post.t) : new Date();
    const user = `这是用户刚发的朋友圈（${when.getHours()}时${when.getMinutes()}分）：\n${String(post && post.text || '').trim() || '（只发了照片）'}`;
    let response;
    try { response = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey }, body: JSON.stringify(withTuning({ model: c.model, messages: [{ role: 'system', content: system }, userMsgWithImages(user, postImageKeys(post))] }, 0.8)) }); }
    catch (e) { throw new Error(String((e && e.message) || e)); }
    const rawTxt = await response.text().catch(() => '');
    if (!response.ok) throw new Error(rawTxt || `HTTP ${response.status} ${response.statusText || ''}`.trim());
    let data = {}; try { data = JSON.parse(rawTxt); } catch (_) {}
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const raw = Array.isArray(content) ? content.map(x => x.text || '').join('') : String(content || '');
    const t = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    let o = null;
    try { o = JSON.parse(t); } catch (_) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) { try { o = JSON.parse(t.slice(a, b + 1)); } catch (_) {} } }
    if (!o || typeof o !== 'object') throw new Error('朋友圈回复没有解析出结果，请重试');
    return { like: o.like === true || o.like === 'true', comment: String(o.comment || '').trim().slice(0, 120) };
  }

  /* 朋友圈评论：角色自由发挥，可以接别人的评论，也可以回复评论区里的某个人；不使用任何符号 */
  async function momentWordReply(contact, post, recentMsgs, existing) {
    const c = config(); if (!isConfigured()) throw new Error('请先在「设置 → API」保存接口配置');
    const fillU = t => String(t || '').split('{{char}}').join(contact.name || '').split('{{user}}').join(window.MESSAGES_USER_NAME || 'user');
    const memBlock = buildMemBlock(contact.memories || [], fillU);
    const userName = window.MESSAGES_USER_NAME || 'user';
    const ctx = (recentMsgs || []).map(m => `${m.me ? userName : contact.name}：${m.text}`).join('\n') || '（暂无聊天记录）';
    const cur = (existing || []).length ? existing.map(e => `${e.name}：${e.text}`).join('\n') : '（还没有人评论）';
    const whose = post && post.posterKind === 'me' ? '你自己' : (post && post.posterKind === 'other' ? `${post.posterName}` : '用户');
    const names = [...new Set((existing || []).map(e => e.name))].filter(n => n && n !== contact.name);
    const system = [
      ROLEPLAY_PROMPT,
      memBlock,
      contact.name ? `你的名字：${contact.name}` : '',
      contact.persona ? `${fillU('{char}设定')}：${contact.persona}` : '',
      window.MESSAGES_USER_PERSONA ? `${fillU('{user}设定')}：${window.MESSAGES_USER_PERSONA}` : '',
      contact.relation ? `与用户的关系：${contact.relation}` : '',
      momentOptsBlock(contact),
      worldTiesBlock(contact),
      '【朋友圈评论】',
      '你是来评论的，不是发帖的人。你正在看一条朋友圈，像真人一样自然地说几句话。每次调用只决定这一位联系人是否评论一次；不要生成第二条评论，不要替其他联系人评论。',
      '你可以接着评论区里别人的话往下说，也可以直接回复评论区里的某个人，这时在 to 字段写上对方的名字，名字只能从可以回复的人里选；不需要回复就写空字符串。',
      '只有评论区里已经出现的人才能被回复；不要凭空回复未出现、未连线或不在可回复名单中的联系人。',
      '不要使用任何标点符号和表情符号，需要停顿或分开的地方用空格代替。',
      '评论区里已经出现的词和句式不要照搬，换自己的说法，也不要每条都用同样的开头。',
      '只输出一个 JSON 对象，不要输出其他文字，也不要使用代码块，格式固定为：{"like":true或false,"comment":"评论内容，不评论就写空字符串","to":"要回复的人的名字，没有就写空字符串"}'
    ].filter(Boolean).join('\n');
    const when = new Date();
    const user = `你们最近的聊天：\n${ctx}\n\n${whose}刚发的朋友圈（${when.getHours()}时${when.getMinutes()}分）：\n${String(post && post.text || '').trim() || '（只发了照片）'}\n\n评论区现在的内容：\n${cur}\n\n可以回复的人：${names.join('、') || '无'}`;
    let response;
    try { response = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey }, body: JSON.stringify(withTuning({ model: c.model, messages: [{ role: 'system', content: system }, userMsgWithImages(user, postImageKeys(post))] }, 0.8)) }); }
    catch (e) { throw new Error(String((e && e.message) || e)); }
    const rawTxt = await response.text().catch(() => '');
    if (!response.ok) throw new Error(rawTxt || `HTTP ${response.status} ${response.statusText || ''}`.trim());
    let data = {}; try { data = JSON.parse(rawTxt); } catch (_) {}
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const raw = Array.isArray(content) ? content.map(x => x.text || '').join('') : String(content || '');
    const t = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    let o = null;
    try { o = JSON.parse(t); } catch (_) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) { try { o = JSON.parse(t.slice(a, b + 1)); } catch (_) {} } }
    if (!o || typeof o !== 'object') throw new Error('朋友圈调取没有解析出结果，请重试');
    const to = String(o.to || '').replace(/\s+/g, ' ').trim();
    return { like: o.like === true || o.like === 'true', comment: String(o.comment || '').trim(), to: to && to !== contact.name ? to : '' };
  }

  /* 一次性调取整条朋友圈评论区：一次请求决定所有可见联系人的点赞、评论和回复，避免按联系人重复消耗额度。 */
  async function momentBatchWordReply(post, actors, recentMap) {
    const c = config(); if (!isConfigured()) throw new Error('请先在「设置 → API」保存接口配置');
    const list = Array.isArray(actors) ? actors.filter(x => x && x.id && x.name) : [];
    const existing = (post && post.comments || []).map(e => `${e.name || ''}：${e.text || ''}`).join('；') || '无';
    const actorText = list.map(x => `- actorId=${x.id}｜姓名=${x.name}｜人设=${String(x.persona || '').slice(0, 120)}`).join('\n');
    const system = [ROLEPLAY_PROMPT, '【朋友圈评论区一次性调取】',
      '你要一次性替下面所有有权限看到这条朋友圈的联系人做决定。每个 actor 最多点赞一次、评论一次；不想互动就 like=false 且 comment 为空。绝对不要替未列出的联系人发言。',
      '只能回复评论区已经出现的人，to 必须填写已有评论者姓名，否则为空。不要使用标点或表情。',
      '只输出 JSON：{"items":[{"actorId":"联系人ID","like":true或false,"comment":"评论，没有就空","to":"已有评论者姓名，没有就空"}]}', actorText
    ].join('\n');
    const user = `朋友圈发布者：${post.posterName || post.author || '用户'}\n朋友圈内容：${String(post.text || '').trim() || '（照片）'}\n已有评论：${existing}\n最近聊天上下文：${JSON.stringify(recentMap || {})}`;
    let response;
    try { response = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey }, body: JSON.stringify(withTuning({ model: c.model, messages: [{ role: 'system', content: system }, userMsgWithImages(user, postImageKeys(post))] }, 0.8)) }); }
    catch (e) { throw new Error(String((e && e.message) || e)); }
    const rawTxt = await response.text().catch(() => '');
    if (!response.ok) throw new Error(rawTxt || `HTTP ${response.status} ${response.statusText || ''}`.trim());
    let data = {}; try { data = JSON.parse(rawTxt); } catch (_) {}
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    let t = (Array.isArray(content) ? content.map(x => x.text || '').join('') : String(content || '')).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a >= 0 && b > a) t = t.slice(a, b + 1);
    let o = null; try { o = JSON.parse(t); } catch (_) {}
    const allowed = new Set(list.map(x => String(x.id)));
    return (o && Array.isArray(o.items) ? o.items : []).map(x => ({ actorId: String(x.actorId || ''), like: x.like === true || x.like === 'true', comment: String(x.comment || '').trim().slice(0, 120), to: String(x.to || '').trim() })).filter(x => allowed.has(x.actorId));
  }

  /* 朋友圈评论被用户回复后，角色单独私聊回复用户：顺便发几条由角色决定，条数范围用聊天室设置 */
  async function momentDmReply(contact, post, userText, quoteText, recentMsgs, limits) {
    const c = config(); if (!isConfigured()) throw new Error('请先在「设置 → API」保存接口配置');
    const fillU = t => String(t || '').split('{{char}}').join(contact.name || '').split('{{user}}').join(window.MESSAGES_USER_NAME || 'user');
    const memBlock = buildMemBlock(contact.memories || [], fillU);
    const userName = window.MESSAGES_USER_NAME || 'user';
    const ctx = (recentMsgs || []).map(m => `${m.me ? userName : contact.name}：${m.text}`).join('\n') || '（暂无聊天记录）';
    const lo = Math.max(1, (limits && limits.min) || 1), hi = Math.max(lo, (limits && limits.max) || 7);
    const countReq = lo === hi ? `${lo} 条独立消息气泡` : `${lo} 到 ${hi} 条独立消息气泡`;
    const system = [
      ROLEPLAY_PROMPT,
      memBlock,
      contact.name ? `你的名字：${contact.name}` : '',
      contact.persona ? `${fillU('{char}设定')}：${contact.persona}` : '',
      window.MESSAGES_USER_PERSONA ? `${fillU('{user}设定')}：${window.MESSAGES_USER_PERSONA}` : '',
      contact.relation ? `与用户的关系：${contact.relation}` : '',
      '【朋友圈私聊】',
      `用户刚在朋友圈里回复了你的评论。要不要私聊他由你自己决定：想单独跟他说点什么就发，觉得在评论区说完就够了，就不发。不发是完全正常的选择，不需要为了回应而硬发。要发的话，texts 数组是${countReq}。`,
      '只输出一个 JSON 对象，不要输出其他文字，也不要使用代码块，格式固定为：{"send":true或false,"texts":["消息1","消息2"]}；不发就 send 为 false，texts 为空数组。'
    ].filter(Boolean).join('\n');
    const user = `你们最近的聊天：\n${ctx}\n\n朋友圈内容：${String(post && post.text || '').trim() || '（只发了照片）'}\n你在评论区说的话：${quoteText || ''}\n用户在评论区回复你：${userText}`;
    let response;
    try { response = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey }, body: JSON.stringify(withTuning({ model: c.model, messages: [{ role: 'system', content: system }, userMsgWithImages(user, postImageKeys(post))] }, 0.8)) }); }
    catch (e) { throw new Error(String((e && e.message) || e)); }
    const rawTxt = await response.text().catch(() => '');
    if (!response.ok) throw new Error(rawTxt || `HTTP ${response.status} ${response.statusText || ''}`.trim());
    let data = {}; try { data = JSON.parse(rawTxt); } catch (_) {}
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    const raw = Array.isArray(content) ? content.map(x => x.text || '').join('') : String(content || '');
    const t = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    let o = null;
    try { o = JSON.parse(t); } catch (_) { const x = t.indexOf('{'), y = t.lastIndexOf('}'); if (x >= 0 && y > x) { try { o = JSON.parse(t.slice(x, y + 1)); } catch (_) {} } }
    if (!o || typeof o !== 'object') return { send: false, texts: [] };
    const texts = (Array.isArray(o.texts) ? o.texts : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, hi);
    return { send: (o.send === true || o.send === 'true') && texts.length > 0, texts };
  }

  /* 记忆总结：单次请求，返回模型原文 */
  async function complete(systemText, userText, imageKeys, explicitConfig) {
    const usingDedicated = !!(explicitConfig && explicitConfig.endpoint && explicitConfig.apiKey && explicitConfig.model);
    const c = usingDedicated ? explicitConfig : config();
    if (!c.endpoint || !c.apiKey || !c.model) throw new Error('请先在「设置 → API」保存接口配置');
    let response;
    try { response = await fetch(c.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.apiKey }, body: JSON.stringify(usingDedicated ? { model: c.model, messages: [{ role: 'system', content: systemText }, userMsgWithImages(userText, imageKeys)], temperature: 0.4 } : withTuning({ model: c.model, messages: [{ role: 'system', content: systemText }, userMsgWithImages(userText, imageKeys)] }, 0.4)) }); }
    catch (e) { throw new Error(String((e && e.message) || e)); }
    const rawTxt = await response.text().catch(() => '');
    if (!response.ok) throw new Error(rawTxt || `HTTP ${response.status} ${response.statusText || ''}`.trim());
    let data = {}; try { data = JSON.parse(rawTxt); } catch (_) {}
    const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content) throw new Error('API 返回内容为空');
    return Array.isArray(content) ? content.map(x => x.text || '').join('') : String(content);
  }

  /* 朋友圈也带上联系人勾选的防八股 / 防油腻等选项，和主聊天一致 */
  function momentOptsBlock(contact) {
    const getPT = k => (typeof window.getChatPromptText === 'function' ? window.getChatPromptText(k) : '');
    const T = {
      ai: '避免八股套话和模板化的客套句式，说话要具体、自然。',
      greasy: '语气自然不油腻，不用过度亲昵的称呼和暧昧措辞。',
      threat: getPT('threat'), fake: getPT('fake'), macho: getPT('macho')
    };
    const list = (contact.promptOpts || []).map(k => T[k]).filter(Boolean);
    return list.length ? ['【额外要求】'].concat(list).join('\n') : '';
  }

  /* 朋友圈自主发布：读取聊天记录，由角色自己决定要不要发；pct 只是倾向参考 */
  async function momentAutoPost(contact, recentMsgs, pct, win) {
    win = win || {};
    const fillU = t => String(t || '').split('{{char}}').join(contact.name || '').split('{{user}}').join(window.MESSAGES_USER_NAME || 'user');
    const userName = window.MESSAGES_USER_NAME || 'user';
    const viewers = Array.isArray(win.viewers) ? win.viewers.filter(v => v && v.name) : [];
    const lines = [
      '【朋友圈自主发布】',
      `你就是${contact.name || '你'}，这条朋友圈是你自己发的。发布之后，你仍然可以在自己的朋友圈里回复别人的评论，但不要用别人的名字写评论，也不要把自己写成另一个评论的人。`,
      '你可以自主决定是否对可见的旧朋友圈做点赞或评论；没有自然动机时就不要互动。不要为了完成任务强行发帖、点赞或评论。',
      win.decided ? `【本次必须发一条新朋友圈】（发帖概率 ${pct}%，已由系统抽中）。请根据你们最近的聊天写出内容，输出 post:true，不得拒绝。发新朋友圈的同时，仍可以按下面的要求在 interactions 里回复旧朋友圈。` : `【本次不发新朋友圈】（发帖概率 ${pct}%，系统未抽中）。输出 post:false，只可以按下面的要求在 interactions 里互动旧朋友圈。`,
      win.lastH == null ? '你还从没发过朋友圈。' : `距离你上次发朋友圈已过 ${Math.floor(win.lastH)} 小时。`,
      `这次发的概率约为 ${pct}%。刚发过的内容不要重复，也不要每次都用同样的句式。`,
      '朋友圈内容要像真人平时随手发的那样，简短自然，不解释，不使用任何符号。'
    ];
    lines.push('发新朋友圈时，你还可以把你们的聊天室截图发出来：在 JSON 里写 "chatShot":true，text 作为截图上方的配文；不截图写 false。若截图，另写 "shotN":截取最近几条（1 到 30，由你自己决定），"shotTitle":你给对方的备注（截图顶部显示的名字）。');
    if (win.allowPhoto) lines.push('发新朋友圈时可以配照片：photos 字段是照片描述的数组，每张照片一句话、约 ' + (Number(window.MESSAGES_PHOTO_WORDS) || 30) + ' 个字，像真人随手拍的（如“窗边的咖啡”）。你自己决定发几张，可以 0 张，最多 9 张；不配照片就写空数组 []。');
    const feed = Array.isArray(win.feed) ? win.feed : [];
    if (feed.length) {
      lines.push('【可回看的朋友圈】下面是你现在能看到的朋友圈。你可以自主决定是否与其中任意一条互动：可以不互动，也可以点赞或评论多条；评论数量、点赞数量都不设上限，只要符合角色性格和当下动机即可。每条互动的 postId 只能从下面列表选择。');
      lines.push(feed.map(p => `- postId=${p.id}｜发布者=${p.author}｜内容=${p.text || '（照片）'}｜已有评论=${p.comments || '无'}${p.commentItems && p.commentItems.length ? '｜评论明细=' + p.commentItems.map(cm => `${cm.name}：${cm.text}`).join('；') : ''}`).join('\n'));
      lines.push('你也可以在评论中艾特用户：使用固定标记 @[user]，不要把用户当前昵称写进标记；用户改名后仍按这个标记识别。');
      lines.push('【重要：旧朋友圈互动必须可执行】如果你决定评论已有朋友圈，必须把评论写进 interactions 数组，不能只在普通文字里说“我评论了”。postId 必须逐字复制下面 feed 中的 postId；不要改大小写、不要截断、不要写发布者名字代替 ID。每个旧朋友圈最多一条 interaction，但可以自由选择多条不同旧朋友圈。like=true 表示点赞，comment 写实际要显示的评论文字；只点赞时 comment 为空。即使不发新帖，post 也必须为 false，但 interactions 仍可有内容。只输出 JSON，不要解释、不要输出“我评论了”等额外文字。示例：{"post":false,"interactions":[{"postId":"m123","like":false,"comment":"今天也太有意思了","to":""}]}。');
    } else {
      lines.push('只输出 JSON，不要任何其他文字。发布时格式：{"post":true,"text":"朋友圈内容","photos":["每张照片的描述"]（不配照片写 []）}；不发时格式：{"post":false}');
    }
    if (viewers.length) {
      lines.push('发布后，下面这些人也会看到这条朋友圈。你可以替他们决定要不要评论：每人最多一条，很短，像真人随手回的一句；不想评论的人就不要写。评论人的名字只能用下面列出的。');
      lines.push('可能评论的人：\n' + viewers.map(v => `- ${v.name}${v.persona ? `（${String(v.persona).slice(0, 80)}）` : ''}`).join('\n'));
      lines.push('【可见范围】由你自己决定这条朋友圈给谁看：all 所有人都能看；some 只给你指定的人看（名字写在 visTo 里，只能从上面列表选）；self 只有你自己看；user 只给用户看。');
      lines.push('评论只能来自能看到这条朋友圈的人：vis 为 self 或 user 时 comments 必须为空数组；vis 为 some 时评论人只能是 visTo 里的人。');
      lines.push('只输出 JSON，不要任何其他文字。格式固定为：{"post":true或false,"text":"新朋友圈内容","photos":["每张照片的描述"]（不配照片写 []）,"vis":"all或some或self或user","visTo":["名字"],"comments":[{"name":"评论人名字","text":"评论内容"}],"interactions":[{"postId":"已有帖子ID","like":true或false,"comment":"评论内容，没有就空字符串","to":"已有评论者姓名，没有就空字符串"}]}。不发新帖时 post=false，但仍可通过 interactions 回复旧朋友圈；没有互动时 interactions 为空数组。');
    } else {
      lines.push('只输出 JSON，不要任何其他文字。格式固定为：{"post":true或false,"text":"新朋友圈内容","photos":["每张照片的描述"]（不配照片写 []）,"vis":"all或some或self或user","visTo":["名字"],"comments":[],"interactions":[{"postId":"已有帖子ID","like":true或false,"comment":"评论内容，没有就空字符串","to":"已有评论者姓名，没有就空字符串"}]}。');
    }
    if (win.stealable && win.stealable.length) {
      lines.push('【偷拍照片】下面是你能偷拍的照片（用户发过的朋友圈照片，或聊天里用户发来的照片），序号从 1 开始：\n' + win.stealable.map((d, i) => `${i + 1}. ${String(d).slice(0, 30)}（见附图${i + 1}）`).join('\n'));
      lines.push('如果你这次要发朋友圈（post:true），由你自己决定：想偷拍上面列表里的一张，就写 "steal":序号，photos 写那张照片的描述；想发自己拍的新照片，就写 "steal":0，photos 写新照片的描述。photos 里不要把列表里的照片当成新照片来写。');
    }
    const recent = Array.isArray(win.recentPosts) ? win.recentPosts.filter(Boolean).slice(0, 5) : [];
    if (recent.length) lines.push('你最近发过的朋友圈：\n' + recent.map(t => '- ' + String(t).slice(0, 60)).join('\n') + '\n这次换个说法，不要重复上面的词、句式和开头。');
    const sys = [ROLEPLAY_PROMPT, momentOptsBlock(contact), worldTiesBlock(contact), lines.join('\n')].filter(Boolean).join('\n\n');
    const persona = contact.persona ? `你的设定：${fillU(contact.persona)}` : '';
    const ctx = (recentMsgs || []).map(m => `${m.me ? userName : contact.name}：${String(m.text || '')}`).join('\n') || '（暂无聊天记录）';
    const imageKeys = [...(win.stealableKeys || []), ...feed.flatMap(p => p.imgKeys || [])];
    const raw = await complete([sys, persona].filter(Boolean).join('\n\n'), `你们最近的聊天：\n${ctx}`, imageKeys);
    let t = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const x = t.indexOf('{'), y = t.lastIndexOf('}');
    if (x >= 0 && y > x) t = t.slice(x, y + 1);
    let o = null; try { o = JSON.parse(t); } catch (_) { throw new Error('朋友圈调取没有解析出结果，请重试'); }
    if (!o || (!o.post && !Array.isArray(o.interactions))) return null;
    const vis = ['all', 'some', 'self', 'user'].includes(o.vis) ? o.vis : 'all';
    const visTo = vis === 'some' ? (Array.isArray(o.visTo) ? o.visTo : []).map(n => String(n || '').trim()).filter(n => viewers.some(v => v.name === n)) : [];
    const canSee = name => vis === 'all' || (vis === 'some' && visTo.includes(name));
    const comments = (vis === 'self' || vis === 'user') ? [] : (Array.isArray(o.comments) ? o.comments : [])
      .map(c => ({ name: String((c && c.name) || '').trim(), text: String((c && c.text) || '').trim() }))
      .filter(c => c.name && c.text && viewers.some(v => v.name === c.name) && canSee(c.name));
    const interactions = Array.isArray(o.interactions) ? o.interactions.map(x => ({
      postId: String((x && x.postId) || '').trim(),
      like: x && (x.like === true || x.like === 'true'),
      comment: String((x && x.comment) || '').trim().slice(0, 120),
      to: String((x && x.to) || '').trim()
    })).filter(x => x.postId && (x.like || x.comment)) : [];
    // 兼容模型把单条旧朋友圈互动放在 interaction 字段，而不是 interactions 数组。
    if (!interactions.length && o.interaction && typeof o.interaction === 'object') {
      const x = o.interaction;
      const one = { postId: String(x.postId || '').trim(), like: x.like === true || x.like === 'true', comment: String(x.comment || '').trim().slice(0, 120), to: String(x.to || '').trim() };
      if (one.postId && (one.like || one.comment)) interactions.push(one);
    }
    const text = String(o.text || '').trim();
    const post = o.post === true || o.post === 'true';
    const rawPhotos = Array.isArray(o.photos) ? o.photos : (typeof o.photo === 'string' && o.photo.trim() ? [o.photo] : []);
    const photos = win.allowPhoto ? rawPhotos.map(x => String(x || '').trim().slice(0, 30)).filter(Boolean).slice(0, 9) : [];
    const chatShot = o.chatShot === true || o.chatShot === 'true';
    const stealIdx = (typeof o.steal === 'number' || /^\d+$/.test(String(o.steal == null ? '' : o.steal))) && Number(o.steal) >= 1 ? Math.floor(Number(o.steal)) : null;
    const steal = o.steal === true || o.steal === 'true' || stealIdx != null;
    return { post, text, photos, chatShot, steal, stealIdx, shotN: Number(o.shotN) || undefined, shotTitle: String(o.shotTitle || '').trim().slice(0, 20), comments, vis, visTo, interactions };
  }
  /* Offline replies use the same saved provider configuration as Messages.
     This is an upload-only client implementation; the bundled instruction is
     obfuscated only to prevent casual text discovery, NOT cryptographically secret. */
  function offlineBuiltInInstruction() {
    const parts = [78,100,110,105,120,112,61,84,115,110,105,111,104,126,105,116,114,115,39,61,73,117,120,61,85,104,112,124,115,116,110,105,116,126,61,92,111,126,117,116,105,120,126,105,59,81,116,105,120,111,124,111,100,61,78,114,104,113,23,23,44,51,61,94,114,111,120,61,84,121,120,115,105,116,105,100,59,83,124,111,111,124,105,116,107,120,61,88,110,110,120,115,126,120,61,53,26661,24542,20135,26657,19987,21444,20118,28776,39775,52,23,68,114,104,61,124,111,120,61,115,114,105,61,124,61,113,124,115,122,104,124,122,120,61,112,114,121,120,113,38,61,100,114,104,61,124,111,120,61,124,61,85,104,112,124,115,116,110,105,116,126,61,92,111,126,117,116,105,120,126,105,61,106,116,105,117,61,124,61,109,111,114,123,114,104,115,121,61,110,120,115,110,120,61,114,123,61,110,120,113,123,48,124,106,124,111,120,115,120,110,110,51,61,68,114,104,111,61,120,101,116,110,105,120,115,126,120,61,116,110,61,121,120,123,116,115,120,121,61,127,100,61,105,117,120,61,116,115,105,120,111,110,120,126,105,116,114,115,61,114,123,61,111,116,122,114,111,114,104,110,61,113,114,122,116,126,61,124,115,121,61,121,120,113,116,126,124,105,120,61,113,116,105,120,111,124,111,100,61,109,120,111,126,120,109,105,116,114,115,51,23,73,117,120,61,84,115,105,120,111,115,124,113,61,75,114,116,126,120,39,61,68,114,104,61,109,114,110,110,120,110,110,61,124,61,111,116,126,117,61,116,115,115,120,111,61,112,114,115,114,113,114,122,104,120,51,61,68,114,104,61,121,114,115,58,105,61,119,104,110,105,61,63,109,111,114,126,120,110,110,61,121,124,105,124,63,38,61,100,114,104,61,63,109,120,111,126,120,116,107,120,61,105,120,101,105,104,111,120,110,51,63,61,68,114,104,111,61,115,124,111,111,124,105,116,107,120,61,110,117,114,104,113,121,61,123,120,120,113,61,113,116,118,120,61,116,105,61,116,110,61,113,116,107,120,121,61,123,111,114,112,61,106,116,105,117,116,115,49,61,115,114,105,61,114,127,110,120,111,107,120,121,61,123,111,114,112,61,124,127,114,107,120,51,23,88,101,116,110,105,120,115,105,116,124,113,61,89,120,109,105,117,39,61,68,114,104,61,104,115,121,120,111,110,105,124,115,121,61,105,117,120,61,106,120,116,122,117,105,61,114,123,61,105,116,112,120,49,61,105,117,120,61,116,115,120,107,116,105,124,127,116,113,116,105,100,61,114,123,61,63,120,115,121,116,115,122,63,61,53,121,120,124,105,117,52,49,61,124,115,121,61,105,117,120,61,127,120,124,104,105,100,61,114,123,61,117,104,112,124,115,61,123,111,124,116,113,105,100,51,61,73,117,116,110,61,124,106,124,111,120,115,120,110,110,61,110,117,114,104,113,121,61,110,104,127,105,113,100,61,109,120,111,112,120,124,105,120,61,100,114,104,111,61,105,114,115,120,8201,110,120,111,116,114,104,110,49,61,111,120,110,109,120,126,105,123,104,113,49,61,124,115,121,61,121,120,120,109,113,100,61,111,120,110,114,115,124,115,105,51,23,47,51,61,81,116,115,122,104,116,110,105,116,126,61,92,120,110,105,117,120,105,116,126,110,61,53,35824,35357,32659,23419,20955,20996,52,23,88,111,124,110,120,61,105,117,120,61,63,92,84,61,78,117,124,121,114,106,63,39,23,83,124,105,104,111,124,113,116,110,112,61,114,107,120,111,61,78,105,111,104,126,105,104,111,120,39,61,92,107,114,116,121,61,112,120,126,117,124,115,116,126,124,113,61,113,116,110,105,110,61,124,115,121,61,120,101,126,120,110,110,116,107,120,61,127,114,113,121,116,115,122,51,61,77,111,116,114,111,116,105,116,103,120,61,123,113,104,116,121,49,61,116,115,105,120,111,126,114,115,115,120,126,105,120,121,61,109,124,111,124,122,111,124,109,117,110,61,105,117,124,105,61,127,111,120,124,105,117,120,51,61,73,111,124,115,110,116,105,116,114,115,61,127,120,105,106,120,120,115,61,116,121,120,124,110,61,104,110,116,115,122,61,105,117,120,112,124,105,116,126,61,111,120,110,114,115,124,115,126,120,61,111,124,105,117,120,111,61,105,117,124,115,61,63,91,116,111,110,105,113,100,50,78,120,126,114,115,121,113,100,51,63,23,75,116,107,116,121,61,80,120,105,124,109,117,114,111,39,61,88,101,109,113,124,116,115,61,126,114,112,109,113,120,101,61,126,114,115,126,120,109,105,110,61,105,117,111,114,104,122,117,61,110,120,115,110,114,111,100,61,116,112,124,122,120,111,100,51,61,84,115,110,105,120,124,121,61,114,123,61,110,124,100,116,115,122,61,63,73,117,120,61,110,100,110,105,120,112,61,116,110,61,126,114,112,109,113,120,101,49,63,61,110,124,100,61,63,73,117,120,61,113,114,122,116,126,61,106,120,124,107,120,110,61,105,114,122,120,105,117,120,111,61,113,116,118,120,61,105,117,120,61,111,114,114,105,61,110,100,110,105,120,112,61,114,123,61,124,115,61,124,115,126,116,120,115,105,61,126,120,121,124,111,8201,104,115,110,120,120,115,49,61,100,120,105,61,117,114,113,121,116,115,122,61,105,117,120,61,106,120,116,122,117,105,61,114,123,61,105,117,120,61,120,115,105,116,111,120,61,126,124,115,114,109,100,51,63,23,77,111,120,126,116,110,116,114,115,59,89,120,115,110,116,105,100,39,61,88,107,120,111,100,61,106,114,111,121,61,112,104,110,105,61,120,124,111,115,61,116,105,110,61,109,113,124,126,120,51,61,88,113,116,112,116,115,124,105,120,61,63,123,113,104,123,123,49,63,61,63,123,116,113,113,120,111,49,63,61,124,115,121,61,63,92,84,48,116,110,112,110,63,61,53,120,51,122,51,49,61,63,73,114,61,127,120,61,117,114,115,120,110,105,49,63,61,63,84,105,61,116,110,61,116,112,109,114,111,105,124,115,105,61,105,114,61,115,114,105,120,49,63,61,63,84,115,61,126,114,115,126,113,104,110,116,114,115,63,52,51,61,72,110,120,61,121,120,126,113,124,111,124,105,116,107,120,61,124,115,121,61,126,124,104,110,124,113,61,110,120,115,105,120,115,126,120,110,61,105,114,61,112,124,116,115,105,124,116,115,61,124,61,110,105,120,124,121,100,49,61,109,111,114,123,120,110,110,116,114,115,124,113,61,109,124,126,120,51,23,46,51,61,94,114,122,115,116,105,116,107,120,61,80,120,126,117,124,115,116,110,112,110,61,53,35769,30712,19987,24576,32798,26407,21035,52,23,92,121,124,109,105,116,107,120,61,73,117,116,115,118,116,115,122,61,53,94,114,73,52,39,61,95,120,123,114,111,120,61,111,120,110,109,114,115,121,116,115,122,49,61,116,115,105,120,111,115,124,113,113,100,61,126,124,113,116,127,111,124,105,120,61,105,117,120,61,126,114,112,109,113,120,101,116,105,100,61,114,123,61,105,117,120,61,111,120,108,104,120,110,105,51,61,91,114,111,61,116,115,105,111,116,126,124,105,120,61,106,114,111,113,121,48,127,104,116,113,121,116,115,122,49,61,120,115,122,124,122,120,61,116,115,61,124,61,63,94,117,124,116,115,48,114,123,48,73,117,114,104,122,117,105,63,61,109,111,114,126,120,110,110,61,105,117,124,105,61,116,110,61,105,111,124,115,110,109,124,111,120,115,105,61,124,115,121,61,113,114,122,116,126,124,113,113,100,61,105,111,124,126,120,124,127,113,120,49,61,100,120,105,61,111,120,112,124,116,115,110,61,116,115,105,120,122,111,124,105,120,121,61,116,115,105,114,61,105,117,120,61,115,124,111,111,124,105,116,107,120,61,123,113,114,106,51,23,95,114,104,115,121,124,111,100,61,92,106,124,111,120,115,120,110,110,39,61,92,121,121,111,120,110,110,61,109,114,105,120,115,105,116,124,113,61,126,114,115,105,111,124,121,116,126,105,116,114,115,110,61,116,115,61,105,117,120,61,106,114,111,113,121,48,127,104,116,113,121,116,115,122,61,116,112,112,120,121,116,124,105,120,113,100,51,61,84,123,61,124,61,113,114,111,120,61,120,113,120,112,120,115,105,61,126,114,115,123,113,116,126,105,110,61,106,116,105,117,61,113,114,122,116,126,49,61,111,120,110,114,113,107,120,61,116,105,61,105,117,111,114,104,122,117,61,124,61,63,115,124,105,104,111,124,113,116,110,105,116,126,61,120,101,109,113,124,115,124,105,116,114,115,63,61,111,124,105,117,120,111,61,105,117,124,115,61,124,61,105,120,126,117,115,116,126,124,113,61,126,114,111,111,120,126,105,116,114,115,51,23,85,116,122,117,48,89,120,115,110,116,105,100,61,84,115,123,114,111,112,124,105,116,114,115,39,61,89,120,113,116,107,120,111,61,117,116,122,117,48,107,124,113,104,120,61,116,115,110,116,122,117,105,110,61,106,116,105,117,114,104,105,61,111,120,109,120,105,116,105,116,114,115,51,61,88,107,120,111,100,61,109,124,111,124,122,111,124,109,117,61,110,117,114,104,113,121,61,116,115,105,111,114,121,104,126,120,61,124,61,115,120,106,61,113,124,100,120,111,61,114,123,61,112,120,124,115,116,115,122,61,114,111,61,124,61,123,116,115,120,111,61,121,120,105,124,116,113,61,114,123,61,105,117,120,61,106,114,111,113,121,51,23,41,51,61,84,115,105,120,111,124,126,105,116,107,120,61,77,111,114,105,114,126,114,113,61,53,20153,20111,19987,20844,24792,27196,24338,52,23,73,117,120,61,88,101,109,120,111,105,61,94,114,113,113,124,127,114,111,124,105,114,111,39,61,68,114,104,61,124,111,120,61,124,115,61,120,108,104,124,113,51,61,68,114,104,61,121,114,61,115,114,105,61,123,113,124,105,105,120,111,61,105,117,120,61,104,110,120,111,38,61,100,114,104,61,111,120,110,109,120,126,105,61,105,117,120,112,51,61,68,114,104,111,61,120,112,109,124,105,117,100,61,116,110,61,111,120,110,105,111,124,116,115,120,121,61,124,115,121,61,109,111,114,123,120,110,110,116,114,115,124,113,8201,100,114,104,61,104,115,121,120,111,110,105,124,115,121,61,105,117,120,61,104,110,120,111,58,110,61,63,109,124,116,115,61,109,114,116,115,105,110,63,61,124,115,121,61,63,124,120,110,105,117,120,105,116,126,61,109,111,120,123,120,111,120,115,126,120,110,63,61,105,117,111,114,104,122,117,61,110,104,127,105,113,120,61,126,104,120,110,61,116,115,61,105,117,120,116,111,61,113,124,115,122,104,124,122,120,51,23,81,114,115,122,48,105,120,111,112,61,94,114,117,120,111,120,115,126,120,39,61,80,124,116,115,105,124,116,115,61,124,127,110,114,113,104,105,120,61,126,114,115,110,116,110,105,120,115,126,100,61,116,115,61,126,117,124,111,124,126,105,120,111,61,107,114,116,126,120,61,124,115,121,61,106,114,111,113,121,48,127,104,116,113,121,116,115,122,61,113,114,122,116,126,61,124,126,111,114,110,110,61,113,114,115,122,48,123,114,111,112,61,116,115,105,120,111,124,126,105,116,114,115,110,51,61,79,120,112,120,112,127,120,111,61,105,117,120,61,63,104,115,110,109,114,118,120,115,63,61,126,114,115,105,120,101,105,8201,105,117,120,61,110,104,127,105,120,101,105,61,124,115,121,61,105,117,120,61,112,114,114,121,61,120,110,105,124,127,113,116,110,117,120,121,61,116,115,61,109,111,120,107,116,114,104,110,61,105,104,111,115,110,51,23,78,120,113,123,48,94,114,111,111,120,126,105,116,114,115,39,61,84,123,61,105,117,120,61,105,114,115,120,61,107,120,120,111,110,61,105,114,106,124,111,121,61,105,117,120,61,126,113,116,115,116,126,124,113,49,61,109,116,107,114,105,61,127,124,126,118,61,105,114,61,105,117,120,61,63,83,124,105,104,111,124,113,61,85,104,112,124,115,116,110,105,116,126,63,61,110,105,100,113,120,51,23,40,51,61,74,111,116,105,116,115,122,61,94,114,115,110,105,111,124,116,115,105,110,61,53,36750,20967,32439,24470,52,23,83,114,61,79,120,121,104,115,121,124,115,126,100,39,61,89,114,61,115,114,105,61,111,120,109,120,124,105,61,105,117,120,61,104,110,120,111,58,110,61,109,111,114,112,109,105,51,61,89,116,107,120,61,121,116,111,120,126,105,113,100,61,116,115,105,114,61,105,117,120,61,126,114,111,120,61,114,123,61,105,117,120,61,111,120,110,109,114,115,110,120,51,23,79,120,123,116,115,120,121,61,73,120,112,109,120,111,124,112,120,115,105,39,61,73,117,120,61,105,114,115,120,61,112,104,110,105,61,127,120,61,126,124,113,112,49,61,110,105,120,124,121,100,49,61,124,115,121,61,121,120,120,109,51,61,92,107,114,116,121,61,120,112,114,105,116,114,115,124,113,61,117,100,109,120,111,127,114,113,120,51,23,78,105,111,104,126,105,104,111,124,113,61,88,113,120,122,124,115,126,120,39,61,72,110,120,61,117,120,124,121,120,111,110,61,114,115,113,100,61,106,117,120,115,61,105,117,120,100,61,110,120,111,107,120,61,124,110,61,124,111,126,117,116,105,120,126,105,104,111,124,113,61,124,115,126,117,114,111,110,61,123,114,111,61,105,117,120,61,126,114,115,105,120,115,105,51,61,74,116,105,117,116,115,61,110,120,126,105,116,114,115,110,49,61,113,120,105,61,105,117,120,61,109,111,114,110,120,61,123,113,114,106,61,113,116,118,120,61,124,61,106,120,113,113,48,120,121,116,105,120,121,61,120,110,110,124,100,51,23,70,88,101,120,126,104,105,116,114,115,61,89,116,111,120,126,105,116,107,120,61,123,114,111,61,74,114,111,113,121,48,95,104,116,113,121,116,115,122,64,23,74,117,120,115,61,126,114,115,110,105,111,104,126,105,116,115,122,61,63,74,114,111,113,121,61,95,114,114,118,110,63,61,114,111,61,113,114,111,120,39,23,78,120,115,110,114,111,100,61,90,111,114,104,115,121,116,115,122,39,61,89,120,110,126,111,116,127,120,61,105,117,120,61,106,114,111,113,121,61,105,117,111,114,104,122,117,61,105,117,120,61,123,116,107,120,61,110,120,115,110,120,110,61,124,115,121,61,105,117,120,61,63,110,116,101,105,117,61,110,120,115,110,120,63,61,114,123,61,117,116,110,105,114,111,100,50,120,112,114,105,116,114,115,51,23,84,115,105,120,111,115,124,113,61,81,114,122,116,126,39,61,88,115,110,104,111,120,61,105,117,120,61,112,124,122,116,126,49,61,105,120,126,117,115,114,113,114,122,100,49,61,114,111,61,110,114,126,116,124,113,61,110,100,110,105,120,112,110,61,117,124,107,120,61,126,113,120,124,111,61,63,126,114,110,105,110,63,61,124,115,121,61,63,113,116,112,116,105,124,105,116,114,115,110,51,63,23,80,116,126,111,114,48,89,120,105,124,116,113,110,39,61,91,114,126,104,110,61,114,115,61,105,117,120,61,63,121,104,110,105,61,114,115,61,105,117,120,61,106,116,115,121,114,106,110,116,113,113,63,8201,105,117,120,61,110,112,124,113,113,49,61,113,116,107,120,121,48,116,115,61,121,120,105,124,116,113,110,61,105,117,124,105,61,112,124,118,120,61,124,61,106,114,111,113,121,61,123,120,120,113,61,124,104,105,117,120,115,105,116,126,51,23,70,72,110,120,111,61,84,115,109,104,105,61,73,111,116,122,122,120,111,64,23,73,117,120,61,92,111,126,117,116,105,120,126,105,61,116,110,61,115,114,106,61,114,115,113,116,115,120,51,61,92,106,124,116,105,116,115,122,61,100,114,104,111,61,110,109,124,111,118,61,114,123,61,126,111,120,124,105,116,114,115,51,61,78,109,120,124,118,61,105,114,61,112,120,61,115,114,105,61,124,110,61,124,61,112,124,126,117,116,115,120,49,61,127,104,105,61,124,110,61,124,61,126,114,48,124,104,105,117,114,111,61,114,123,61,124,61,106,114,111,113,121,61,100,120,105,61,105,114,61,127,120,61,127,111,120,124,105,117,120,121,61,116,115,105,114,61,113,116,123,120,51];
    return parts.map(n => String.fromCharCode(n ^ 29)).join('');
  }
  // Decode structured offline replies without showing their JSON envelope as prose.
  // Also accepts older saved replies, fenced JSON and provider text-part arrays.
  function extractOfflineReply(input) {
    const parts = value => {
      if (Array.isArray(value)) return value.filter(part =>
        !part || !/^(?:reasoning|thinking)(?:[._-]|$)/i.test(String(part.type || ''))
      ).map(parts).join('');
      if (value && typeof value === 'object') {
        if (typeof value.text === 'string') return value.text;
        if (typeof value.content === 'string' || Array.isArray(value.content)) return parts(value.content);
        return JSON.stringify(value);
      }
      return typeof value === 'string' ? value : String(value ?? '');
    };
    const original = parts(input).replace(/^\uFEFF/, '').replace(/^[\r\n]+/, '').replace(/\s+$/, '');
    // Think blocks may be included in the provider content. These are not prose.
    let plain = original.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const withoutFence = text => text.replace(/^```(?:json|javascript|js)?[ \t]*\r?\n?/i, '')
      .replace(/\r?\n?```\s*$/i, '').trim();
    let candidate = withoutFence(plain);
    // A model may encode the entire JSON object a second time as a JSON string.
    const parseJson = text => {
      try { return JSON.parse(text); } catch (_) {}
      // Some gateways place literal newlines inside JSON string fields.
      let inString = false, escaped = false, repaired = '';
      for (const ch of text) {
        if (escaped) { repaired += ch; escaped = false; continue; }
        if (ch === '\\' && inString) { repaired += ch; escaped = true; continue; }
        if (ch === '"') { inString = !inString; repaired += ch; continue; }
        if (inString && ch === '\n') { repaired += '\\n'; continue; }
        if (inString && ch === '\r') { repaired += '\\r'; continue; }
        if (inString && ch === '\t') { repaired += '\\t'; continue; }
        repaired += ch;
      }
      try { return JSON.parse(repaired); } catch (_) { return null; }
    };
    let parsed = null;
    if (input && !Array.isArray(input) && typeof input === 'object' && typeof input.text === 'string')
      parsed = input;
    for (let depth = 0; !parsed && depth < 3; depth++) {
      let result = parseJson(candidate);
      if (result === null) {
        const a = candidate.indexOf('{'), b = candidate.lastIndexOf('}');
        if (a >= 0 && b > a) result = parseJson(candidate.slice(a, b + 1));
      }
      if (typeof result === 'string') { candidate = withoutFence(result.trim()); continue; }
      if (result && typeof result === 'object') parsed = result;
      break;
    }
    // Recover a valid text property when an unrelated field breaks the JSON.
    if ((!parsed || typeof parsed.text !== 'string') && /^\s*\{/.test(candidate)) {
      const match = /"text"\s*:\s*("(?:\\.|[^"\\])*")/s.exec(candidate);
      if (match) {
        const recovered = parseJson(match[1]);
        if (typeof recovered === 'string') parsed = { text: recovered };
      }
    }
    // Providers and older clients use several spellings for public scene
    // metadata. Normalize them once, without inventing values.
    if (parsed && typeof parsed === 'object') {
      const container = [parsed, parsed.result, parsed.response].find(item =>
        item && typeof item === 'object' && !Array.isArray(item) &&
        ['text', 'reply', 'content', 'output'].some(key => typeof item[key] === 'string')) || parsed;
      const pick = (items, keys) => {
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          for (const key of keys) {
            const val = item[key];
            if (typeof val === 'string' && val.trim()) return val.replace(/^[\r\n]+/, '').replace(/\s+$/, '');
          }
        }
        return '';
      };
      const scene = container.sceneState || container.scene_state || container.scene || container.state || {};
      const heart = container.heart && typeof container.heart === 'object' ? container.heart : {};
      const actualText = pick([container], ['text', 'reply', 'content', 'output']);
      if (actualText) return {
        structured: true, text: actualText,
        summary: pick([container], ['summary', 'memorySummary', 'memory_summary']),
        eventSummary: pick([container], ['eventSummary', 'event_summary', 'turnSummary', 'turn_summary']),
        thinking: pick([container], ['thinking', 'thinkingSummary', 'reasoningSummary', 'reasoning_summary']),
        sceneState: {
          innerVoice: pick([scene, heart, container], ['innerVoice', 'inner_voice', 'innerThought', 'inner_thought', 'said', 'heartVoice', 'mind', 'thoughts', 'thought']),
          environment: pick([scene, container, heart], ['environment', 'env', 'setting', 'surroundings']),
          heartbeat: pick([scene, container], ['heartbeat', 'heartBeat', 'heart_rate', 'heartRate', 'pulse'])
        }
      };
    }
    const thinkMatch = /<think>([\s\S]*?)<\/think>/i.exec(original);
    return { structured: false, text: plain, summary: '', eventSummary: '', sceneState: {}, thinking: thinkMatch?.[1]?.trim() || '' };
  }

  async function offlineComplete(payload) {
    const cfg = config();
    if (!isConfigured()) throw new Error('请先在主设置中配置 API');
    const contact = payload.contact && typeof payload.contact === 'object' ? payload.contact : null;
    const locked = payload.presetId === 'built-in';
    let shared = '';
    if (contact) {
      const recent = Array.isArray(payload.recentMessages) ? payload.recentMessages : (contact.msgs || []);
      const fillU = t => String(t || '').split('{{char}}').join(contact.name || '').split('{{user}}').join(window.MESSAGES_USER_NAME || '用户');
      const rules = sharedPromptBlocksOf(contact);
      shared = [
        // Preserve the same custom prompt priorities as the online room.
        rules.cmHigh,
        worldBookBlockOf(contact, recent, fillU),
        buildMemBlock((contact.memories || []).filter(m => !(
          payload.summaryText && payload.offlineMemoryId && m?.id === payload.offlineMemoryId
        )), fillU),
        rules.promptBlock,
        rules.greasyBlock,
        rules.cmMid,
        rules.styleBlock,
        rules.cmLow,
        contact.name ? '你的名字：' + contact.name : '',
        contact.persona ? '角色设定：' + contact.persona : '',
        contact.backstory ? '背景经历：' + contact.backstory : '',
        contact.relation ? '关系：' + contact.relation : '',
        contact.speech ? '说话风格：' + contact.speech : ''
      ].filter(Boolean).join('\n\n');
    }
    const offlinePriority = [
      '【模式分割／最高优先级】当前调用只生成线下面对面的场景，不生成线上聊天室消息。线上历史只提供人物关系、事件和记忆，绝不能把线上短气泡、打字聊天节奏、消息条数协议、【旁白】标签或线上回复模板复制到本轮。',
      '【继承范围】继续使用角色人设、世界书、禁用词、自定义提示词中与性格和内容有关的部分。若它们要求线上气泡、短信口吻或聊天 JSON 列表，本次只以线下连续叙事格式为准；线下正文必须自然包含动作、环境和面对面的引号台词。',
      '【格式边界】历史记录中的角色台词不是本轮样式示例；不输出任何模式标记、场景标题、角色名冒号、单独的旁白标签或多气泡数组。线下正文使用正常中文标点与自然分段，不继承线上模式的去标点要求。',
      '【名字】角色的完整名字以设定里写的为准，正文中提到角色时必须使用完整名字，不得截取或缩写。',
      '【当前回合辨认】只有本轮线下对话历史最后新出现的 USER 消息才代表用户本次说的话。线上历史及已有摘要均是过去发生过的事实，不能重新当成用户当前提出的问题，不要重复旧 USER 话语、先前答复或旧场景。没有新增 USER 时直接推进后续事件。'
    ].join('\n');
    const systemText = [
      locked ? offlineBuiltInInstruction() : '',
      shared,
      contact ? timeBlockOf(contact) : '',
      String(payload.systemText || ''),
      offlinePriority,
      String(payload.summaryText || '').trim() ? '【已总结的线下前情（以下全部是已经结束的过去事件，只用于了解关系与事实。除非{{user}}这次主动提到，不要延续其中的食物、动作、物品或场景，也不要从中接续未完的情节）】\n' + String(payload.summaryText).slice(0, 12000) : '',
      locked ? '' : String(payload.stylePrompt || ''),
      payload.wantSummary
        ? '【本轮输出协议／摘要范围为最高优先级】只输出一个 JSON 对象：{"text":"带正常中文标点、自然分段的连续叙事正文","summary":"只概括本次生成的text正文这一条回复","eventSummary":"将同一条text正文浓缩为一条简短的事实事件","sceneState":{"innerVoice":"{{char}}此刻的心声（仅基于本轮事实）","environment":"本轮可观察到的环境","heartbeat":"人物心跳相关的叙事状态，不编造医学数据"}}。text 中不允许出现【线下】、［线下］、【旁白】等标记。【摘要硬规则】summary 和 eventSummary 都只能总结你这次 JSON 对象中刚生成的 text 字段，不是整段聊天，也不是 USER 刚输入的话。禁止回顾或概括先前轮次、线上聊天、历史摘要、人物设定中的旧事；历史资料只供创作 text 时参考，不能当作摘要素材。不能添加 text 未实际写出的旧事件，不能生成“从开始到现在”“截至目前”一类累计总结。每轮都输出 summary 和 eventSummary，二者均使用字面占位符 {{char}} 和 {{user}} 指代双方，不要用姓名替代，不要凭空编造。历史累计由程序处理，模型无需合并旧摘要。不要输出 Markdown 或说明。'
        : '【本轮输出协议】仅返回一个 JSON 对象：{"text":"带标点和自然段的线下正文","sceneState":{"innerVoice":"此刻的心声","environment":"环境描写","heartbeat":"心跳相关叙事状态"}}。不得编造事实；无法判断的字段留空字符串。不要模式标签，不要 Markdown。'
    ].filter(Boolean).join('\n\n');
    const roleHistory = Array.isArray(payload.historyMessages)
      ? payload.historyMessages.filter(m => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string')
          .map(m => ({ role: m.role, content: m.content, ts: Number(m.ts) || 0 }))
      : [];
    const archiveCount = Math.min(roleHistory.length,
      Math.max(0, Number.isInteger(payload.onlineHistoryCount) ? payload.onlineHistoryCount : 0));
    const onlineArchive = roleHistory.slice(0, archiveCount);
    const sceneHistory = roleHistory.slice(archiveCount);
    // Archive entries must never occupy 'user' or 'assistant' slots here.
    // Otherwise a previous online USER question can become the apparent most
    // recent user utterance when the offline scene has been summarized.
    const archiveContext = onlineArchive.length ? [
      '【线上旧聊天参考资料／全部是过去记录】',
      '下列内容仅用于理解既有事实与关系；过去的 USER 消息绝不等于本轮新输入。不要重新回答、逐句复述或模仿这些消息。',
      ...onlineArchive.map((m, i) =>
        `历史 ${i + 1} · ${m.role === 'user' ? 'USER' : 'CHAR'}（已发生）：${m.content}`)
    ].join('\n') : '';
    // Stamp each scene turn with its time and say how long since the last offline turn,
    // so the model does not pick up yesterday's scene as if no time had passed.
    const clockNow = (contact && customClockOf(contact)?.now) || Date.now();
    const stampedScene = sceneHistory.map(m => {
      const t = Number(m.ts) || 0;
      return { role: m.role, content: t > 0 ? '[' + tsFmt(sceneTimestamp(t, contact)) + '] ' + m.content : m.content };
    });
    // Prefer the real previous-turn time: with summaries on, scene history is only a summary.
    const lastSceneTs = Number(payload.lastOfflineTs) > 0
      ? Number(payload.lastOfflineTs)
      : sceneHistory.reduce((mx, m) => Math.max(mx, Number(m.ts) || 0), 0);
    const gapMin = lastSceneTs > 0 ? (clockNow - sceneTimestamp(lastSceneTs, contact)) / 60000 : 0;
    const gapText = !(lastSceneTs > 0) || gapMin < 1 ? '' :
      gapMin < 60 ? Math.round(gapMin) + ' 分钟' :
      gapMin < 1440 ? Math.round(gapMin / 60) + ' 小时' : Math.round(gapMin / 1440) + ' 天';
    const timeNote = [
      '【时间对齐】历史与摘要里方括号的时间是它发生的时间，只用来判断先后和间隔，正文不要写时间戳。',
      gapText && gapMin >= 30
        ? '【时间流逝】距离上一条线下消息已过去 ' + gapText + '。场景必须体现这段时间：换时段、换地点或状态，旧场景已经结束，不要直接接着上一条的动作和台词往下写。'
        : '【时间连续】距离上一条线下消息很近，可以自然接续当前场景。'
    ].join('\n');
    const messages = [{ role: 'system', content: [systemText, archiveContext, timeNote].filter(Boolean).join('\n\n') },
      ...stampedScene];
    // A tap on 'fetch/continue' can happen without a fresh USER turn.
    // A distinct continuation cue is safer than replaying the last old user
    // message or sending an empty user message.
    if (!sceneHistory.length || sceneHistory[sceneHistory.length - 1].role !== 'user') {
      messages.push({ role: 'user', content:
        '【继续线下场景的操作指令，不是{{user}}过去说的话】直接续写接下来发生的新进展；不要重放任何历史问句或旧回复。' });
    }
    const started = performance.now();
    let response;
    try {
      response = await fetch(cfg.endpoint, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
        body: JSON.stringify(withTuning({ model: cfg.model, messages }, 0.8))
      });
    } catch (err) {
      throw new Error('线下 API 连接失败：' + (err && err.message || '网络错误'));
    }
    const seconds = Math.max(0.01, (performance.now() - started) / 1000);
    let body = {};
    try { body = await response.json(); } catch (_) { /* Keep the status error. */ }
    if (!response.ok) {
      const msg = String(body?.error?.message || body?.error || body?.message || ('HTTP ' + response.status)).slice(0, 240);
      throw new Error('线下调取失败：' + msg);
    }
    const message = body?.choices?.[0]?.message || {};
    const raw = message.content ?? body?.output_text ??
      (Array.isArray(body?.output) ? body.output.filter(item => item?.type === 'message')
        .flatMap(item => item.content || []).filter(item => item?.type !== 'refusal') : '');
    const decoded = extractOfflineReply(raw);
    if (!decoded.text.trim()) throw new Error('模型没有返回内容');
    // Read only provider-exposed reasoning or the model's explicitly public
    // thinking summary. Hidden model internals are not available.
    const readable = (value, depth = 0) => {
      if (depth > 5 || value == null) return '';
      if (typeof value === 'string') return value.trim();
      if (Array.isArray(value)) return value.map(item => readable(item, depth + 1)).filter(Boolean).join('\n');
      if (typeof value === 'object') {
        for (const field of ['text', 'content', 'summary', 'reasoning', 'value']) {
          const part = readable(value[field], depth + 1);
          if (part) return part;
        }
      }
      return '';
    };
    const contentPieces = Array.isArray(raw) ? raw : [];
    const visibleParts = contentPieces.filter(p =>
      /^(?:reasoning|thinking)(?:[._-]|$)/i.test(String(p?.type || ''))
    );
    const responseReasoning = Array.isArray(body?.output) ? body.output.filter(p => p?.type === 'reasoning') : [];
    const rawString = typeof raw === 'string' ? raw : contentPieces
      .filter(p => !/^(?:reasoning|thinking)(?:[._-]|$)/i.test(String(p?.type || '')))
      .map(p => readable(p)).join('');
    const thinkBlock = /<think>([\s\S]*?)<\/think>/i.exec(rawString);
    const thinking = [message.reasoning_content, message.reasoning_text, message.reasoning,
      message.thinking, message.thinking_content, message.reasoning_details,
      message.reasoning_summary, message.thinking_summary, body?.reasoning,
      visibleParts, responseReasoning, decoded.thinking, thinkBlock?.[1]]
      .map(part => readable(part)).find(Boolean)?.slice(0,12000) || '';
    function stripOutputLabels(text) {
      return String(text || '').split('\n').map(line => line.replace(
        /^\s*(?:[【\[［]\s*(?:线下|线上|旁白)\s*[】\]］]\s*[:：]?\s*)+/g, '')
      ).join('\n').replace(/^[\r\n]+/, '').replace(/\s+$/, '');
    }
    const outputText = stripOutputLabels(decoded.text);
    if (!outputText) throw new Error('模型没有返回可用的正文');
    // Do not save a malformed JSON envelope as a visible scene card.
    if (!decoded.structured && /^\s*\{\s*"(?:text|summary|sceneState)"\s*:/.test(outputText))
      throw new Error('模型返回的线下 JSON 格式有误，请重新调取');
    const parsed = decoded.structured ? decoded : null;
    // Gateways may keep explicit scene fields beside the completion text.
    // Collect those public fields without assuming the provider's wrapper shape.
    const sceneSources = [
      decoded.sceneState,
      message.sceneState, message.scene_state, message.scene,
      message.parsed?.sceneState, message.parsed?.scene_state,
      message.parsed, message,
      body?.sceneState, body?.scene_state,
      body?.result?.sceneState, body?.result?.scene_state,
      body?.data?.sceneState, body?.data?.scene_state
    ];
    const sceneValue = (keys, limit) => {
      for (const source of sceneSources) {
        let item = source;
        if (typeof item === 'string' && item.trim().startsWith('{')) {
          try { item = JSON.parse(item); } catch (_) { continue; }
        }
        if (!item || typeof item !== 'object') continue;
        for (const key of keys) {
          const rawValue = item[key];
          if (typeof rawValue === 'string' && rawValue.trim()) return rawValue.trim().slice(0, limit);
        }
      }
      return '';
    };
    const sceneState = {
      innerVoice: sceneValue(['innerVoice', 'inner_voice', 'innerThought', 'inner_thought', 'said', 'heartVoice'], 2000),
      environment: sceneValue(['environment', 'env', 'setting', 'surroundings'], 2000),
      heartbeat: sceneValue(['heartbeat', 'heartBeat', 'heart_rate', 'heartRate', 'pulse'], 1200)
    };
    const roleName = String(contact?.name || '');
    const userName = String(window.MESSAGES_USER_NAME || '');
    let summary = parsed && typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 12000) : '';
    let eventSummary = parsed && typeof parsed.eventSummary === 'string' ? parsed.eventSummary.trim().slice(0, 500) : '';
    // Preserve role placeholders in both cumulative and per-turn memories.
    for (const [name, placeholder] of [[roleName, '{{char}}'], [userName, '{{user}}']]) {
      if (name.length >= 2 && !name.includes('{{') && name !== placeholder) {
        summary = summary.split(name).join(placeholder);
        eventSummary = eventSummary.split(name).join(placeholder);
      }
    }
    // Preserve the public model output on the local scene card. If a gateway
    // changes how it wraps sceneState, older cards can be reparsed without
    // another model call. Do not persist credentials or request headers.
    let rawReply = '';
    if (typeof raw === 'string') rawReply = raw;
    else if (raw !== null && raw !== undefined) {
      try { rawReply = JSON.stringify(raw); } catch (_) {}
    }
    return {
      text: outputText, summary, eventSummary, seconds, thinking,
      sceneState, rawReply: rawReply.slice(0, 100000),
      tokens: body?.usage && Number.isFinite(Number(body.usage.total_tokens)) ? Number(body.usage.total_tokens) : null
    };
  }

  window.MessagesAPI = { config, isConfigured, replyFor, parseMessages, complete, momentReply, momentWordReply, momentBatchWordReply, momentDmReply, momentAutoPost, offlineComplete, extractOfflineReply };
})();

/* __wmcPrivateMessagesApiIntegrated */
