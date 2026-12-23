'use strict';

/* ================= ONLINE · guilds (every rule is enforced by the server) ================= */

let onGuildTab = 'mine'; // mine | explore
let onSearch = { q: '', page: 0 };
const ON_ROLES = { leader: 'LEADER', officer: 'OFFICER', member: 'MEMBER' };

const onMyGuild = () => onGet('guild', () => onRpc('get_guild', { p_id: null }));
const onGuildRole = () => { const g = onMyGuild().data; return g ? g.my_role : null; };

function viewOnlineGuilds() {
  const st = onMyGuild();
  const seg = onSeg('guildtab', [['mine', 'Mi Gremio'], ['explore', 'Explorar']], onGuildTab);
  if (onGuildTab === 'explore') return seg + viewExploreGuilds();
  if (st.data) return seg + viewGuild(st.data);
  if (st.data === undefined) return `${seg}<div class="win"><div class="win-title">Mi Gremio</div>${onState(st, () => '')}</div>`;
  return seg + viewNoGuild();
}

function viewNoGuild() {
  const inv = onGet('invites', () => onRpc('get_my_invites')), pts = onGet('standing', () => onRpc('get_my_standing'));
  const got = (inv.data || []).filter((i) => i.kind === 'invite'), sent = (inv.data || []).filter((i) => i.kind === 'request');
  const row = (i, btns) => `<div class="item">${onIco(i.guild_emblem)}<div class="info"><b>${esc(i.guild_name)}</b><div class="desc">Vence el ${onDate(i.expires_at)}</div></div>${btns}</div>`;
  const points = pts.data ? pts.data.points : 0;
  return `<div class="win"><div class="win-title">Invitaciones</div>${onState(inv, () => (got.length ? got.map((i) => row(i, `<div class="onbtns"><button class="btn small" data-on="answer" data-arg="${i.id}:1">Aceptar</button><button class="btn small" data-on="answer" data-arg="${i.id}:0">Rechazar</button></div>`)).join('') : onEmpty('Sin invitaciones. En Explorar podés pedir ingreso a un Gremio.')))}
      ${sent.length ? `<hr><div class="label">Solicitudes enviadas</div>${sent.map((i) => row(i, `<button class="btn small" data-on="cancel" data-arg="${i.id}">Cancelar</button>`)).join('')}` : ''}</div>
    ${fold('onnewguild', points >= 50 ? 'Podés fundar el tuyo' : `${onNum(points)} de 50 puntos verificados`, `<div class="win"><div class="win-title">Fundar un Gremio</div>
      ${points >= 50 ? `<form data-onform="newguild"><label class="onfield">Nombre<input id="onGName" maxlength="24" minlength="3" autocomplete="off" required></label>
        <label class="onfield">Descripción (opcional)<textarea id="onGDesc" rows="2" maxlength="200"></textarea></label>
        <div class="onfield">Emblema${onIconPicker('emblem', 'shield')}</div><button class="btn block" type="submit">Fundar</button></form>`
    : `<p class="muted" style="margin-top:0">Hacen falta 50 puntos verificados. Las misiones diarias dan entre 10 y 25.</p>${bar('', points, 50)}`}</div>`)}`;
}

function viewGuild(g) {
  const role = g.my_role, staff = role === 'leader' || role === 'officer', members = g.members || [];
  const reqs = g.pending.filter((i) => i.kind === 'request' && !i.is_me), invs = g.pending.filter((i) => i.kind === 'invite' && !i.is_me);
  const mine = g.pending.find((i) => i.is_me);
  const lvFrom = 250 * (g.level - 1) ** 2, lvTo = 250 * g.level ** 2;
  const heir = members.find((m) => !m.is_me && m.role === 'officer') || members.find((m) => !m.is_me);
  return `<div class="win"><div class="win-title">${esc(g.name)}</div>
      <div class="item">${onIco(g.emblem)}<div class="info"><b>Nivel ${g.level}</b><div class="desc">${g.pos ? `Puesto #${onNum(g.pos)} · ` : ''}${members.length} de ${g.max_members} Hunters · desde ${onDate(g.created_at)}</div></div></div>
      ${bar('', g.xp - lvFrom, lvTo - lvFrom)}<div class="muted" style="font-size:13px;text-align:right">${onNum(g.xp)} / ${onNum(lvTo)} puntos</div>
      ${g.description ? `<p style="font-size:15px">${esc(g.description)}</p>` : ''}
      ${!role && onMyGuild().data === null ? (mine ? (mine.kind === 'invite' ? `<button class="btn block" data-on="answer" data-arg="${mine.id}:1">Aceptar invitación</button>` : `<button class="btn block" data-on="cancel" data-arg="${mine.id}">Cancelar solicitud</button>`)
    : members.length >= g.max_members ? '<p class="muted center">El Gremio está completo.</p>' : `<button class="btn block" data-on="request" data-arg="${g.id}">Pedir ingreso</button>`) : ''}</div>
    ${staff && reqs.length ? `<div class="win"><div class="win-title">Solicitudes</div>${reqs.map((i) => `<div class="item">${onIco(i.avatar)}<div class="info"><b>${esc(i.display_name)}</b><div class="desc">@${esc(i.username)}</div></div>
      <div class="onbtns"><button class="btn small" data-on="answer" data-arg="${i.id}:1">Aceptar</button><button class="btn small" data-on="answer" data-arg="${i.id}:0">Rechazar</button></div></div>`).join('')}</div>` : ''}
    <div class="win"><div class="win-title">Hunters</div>${members.map((m) => {
    const can = (role === 'leader' && !m.is_me) || (role === 'officer' && m.role === 'member');
    return `<div class="item ${m.is_me ? 'me' : ''}">${onIco(m.avatar)}<div class="info"><button class="onname" data-on="hunter" data-arg="${esc(m.username)}"><b>${esc(m.display_name)}</b></button><span class="tag">${ON_ROLES[m.role]}</span>
      <div class="desc">@${esc(m.username)} · ${onNum(m.points)} pts esta temporada</div>
      ${can ? `<details><summary class="muted" style="font-size:13px">Gestionar</summary><div class="onbtns" style="margin-top:6px">
        ${role === 'leader' ? `<button class="btn small" data-on="role" data-arg="${esc(m.username)}:${m.role === 'officer' ? 'member' : 'officer'}">${m.role === 'officer' ? 'Quitar rango' : 'Hacer oficial'}</button><button class="btn small" data-on="role" data-arg="${esc(m.username)}:leader">Ceder liderazgo</button>` : ''}
        <button class="btn small danger" data-on="kick" data-arg="${esc(m.username)}">Expulsar</button></div></details>` : ''}</div></div>`;
  }).join('')}</div>
    ${staff ? fold('oninvite', invs.length ? `${invs.length} pendiente${invs.length > 1 ? 's' : ''}` : 'Por usuario', `<div class="win"><div class="win-title">Invitar Hunters</div>
      <form data-onform="invite" class="row"><input id="onInv" placeholder="usuario" maxlength="21" autocapitalize="off" autocomplete="off" required aria-label="Usuario"><button class="btn" type="submit">Invitar</button></form>
      ${invs.map((i) => `<div class="item"><div class="info"><b>${esc(i.display_name)}</b><div class="desc">@${esc(i.username)} · vence el ${onDate(i.expires_at)}</div></div><button class="btn small" data-on="cancel" data-arg="${i.id}">Retirar</button></div>`).join('')}</div>`) : ''}
    ${role ? fold('onguildcfg', ON_ROLES[role], `<div class="win"><div class="win-title">Opciones del Gremio</div>
      ${role === 'leader' ? `<form data-onform="editguild"><label class="onfield">Descripción<textarea id="onGDesc" rows="2" maxlength="200">${esc(g.description)}</textarea></label><div class="onfield">Emblema${onIconPicker('emblem', g.emblem)}</div><button class="btn block" type="submit">Guardar</button></form><hr>` : ''}
      <p class="muted" style="font-size:14px;margin:0">${role !== 'leader' ? 'Tus puntos personales se conservan si te vas.' : heir ? `Si te vas, el liderazgo pasa a <b>${esc(heir.display_name)}</b>.` : 'Sos el último Hunter: si te vas, el Gremio se cierra.'}</p>
      <button class="btn block danger" data-on="leave">Salir del Gremio</button>
      ${role === 'leader' && heir ? '<button class="btn block danger" data-on="delguild">Disolver el Gremio</button>' : ''}</div>`) : ''}`;
}

function viewExploreGuilds() {
  const { q, page } = onSearch;
  const st = onGet(`search:${q}:${page}`, () => onRpc('search_guilds', { p_query: q, p_limit: 20, p_offset: page * 20 }));
  const pages = st.data && st.data.length ? Math.ceil(st.data[0].total / 20) : 0;
  return `<div class="win"><div class="win-title">Explorar Gremios</div>
    <form data-onform="search" class="row" style="margin-bottom:10px"><input id="onQ" value="${esc(q)}" placeholder="Buscar por nombre" maxlength="24" autocomplete="off" aria-label="Buscar por nombre"><button class="btn" type="submit">Buscar</button></form>
    ${onState(st, () => (st.data.length ? st.data.map((g) => `<button class="item onrow" data-on="guild" data-arg="${g.id}">${onIco(g.emblem)}<span class="info"><b>${esc(g.name)}</b><span class="desc">Nivel ${g.level} · ${g.members} de ${g.max_members}${g.description ? ` · ${esc(g.description)}` : ''}</span></span></button>`).join('') : onEmpty(q ? 'Ningún Gremio coincide con esa búsqueda.' : 'Todavía no hay Gremios. El primero puede ser el tuyo.')))}
    ${pages > 1 ? `<div class="row" style="margin-top:12px"><button class="btn small" data-on="gpage" data-arg="-1" ${page ? '' : 'disabled'}>Anterior</button><span class="muted">${page + 1} de ${pages}</span><button class="btn small" data-on="gpage" data-arg="1" ${page + 1 < pages ? '' : 'disabled'}>Siguiente</button></div>` : ''}</div>`;
}

function viewOtherGuild(id) {
  const st = onGet('guild:' + id, () => onRpc('get_guild', { p_id: id }));
  return `<button class="btn small" data-on="back" style="margin-bottom:12px">← Volver</button>${st.data ? viewGuild(st.data) : `<div class="win"><div class="win-title">Gremio</div>${onState(st, () => onEmpty('Ese Gremio ya no existe.'))}</div>`}`;
}

ON_FORMS.newguild = async () => {
  await onRpc('create_guild', { p_name: $('#onGName').value, p_description: $('#onGDesc').value, p_emblem: onPick.emblem });
  onPick = {}; onForget(); onFlash('Gremio fundado.');
};
ON_FORMS.editguild = async () => {
  await onRpc('edit_guild', { p_description: $('#onGDesc').value, p_emblem: onPick.emblem });
  onPick = {}; onForget('guild', 'rank', 'search'); onFlash('Gremio actualizado.');
};
ON_FORMS.invite = async () => {
  const u = $('#onInv').value.trim().replace(/^@/, '');
  await onRpc('invite_hunter', { p_username: u });
  $('#onInv').value = '';
  onForget('guild'); onFlash(`Invitación enviada a @${u.toLowerCase()}.`);
};
ON_FORMS.search = async () => { onSearch = { q: $('#onQ').value.trim(), page: 0 }; };
