'use strict';

/* ================= ONLINE · rankings (calculated by the server) ================= */

const ON_PAGE = 25;
let onRank = { view: 'hunters', season: 'current', page: 0 }; // view: hunters | guilds | history

function viewOnlineRankings() {
  const r = onRank;
  const seg = onSeg('rankview', [['hunters', 'Hunters'], ['guilds', 'Gremios'], ['history', 'Historial']], r.view);
  if (r.view === 'history') return seg + viewRankHistory();
  const se = onGet('seasons', () => onRpc('get_seasons'));
  const seasons = se.data || [], active = seasons.find((s) => s.status === 'active');
  const season = r.season === 'global' ? null : r.season === 'current' ? (active ? active.id : -1) : Number(r.season);
  const picker = `<select id="onSeason" aria-label="Temporada" style="margin-bottom:12px">
    <option value="current" ${r.season === 'current' ? 'selected' : ''}>${active ? esc(active.name) + ' (actual)' : 'Temporada actual'}</option>
    <option value="global" ${r.season === 'global' ? 'selected' : ''}>Global (todas las temporadas)</option>
    ${seasons.filter((s) => s !== active).map((s) => `<option value="${s.id}" ${r.season === String(s.id) ? 'selected' : ''}>${esc(s.name)} (cerrada)</option>`).join('')}</select>`;
  const hunters = r.view === 'hunters';
  const st = se.data ? onGet(`rank:${r.view}:${season}:${r.page}`, () => onRpc(hunters ? 'get_ranking' : 'get_guild_ranking', { p_season: season, p_limit: ON_PAGE, p_offset: r.page * ON_PAGE })) : se;
  const total = st.data && st.data.length ? st.data[0].total : 0, pages = Math.ceil(total / ON_PAGE);
  return `${seg}${hunters ? viewMyPosition(active) : ''}
    <div class="win"><div class="win-title">${hunters ? 'Ranking de Hunters' : 'Ranking de Gremios'}</div>${picker}
    ${onState(st, () => (st.data.length ? st.data.map(hunters ? onHunterRow : onGuildRow).join('') : onEmpty(hunters ? 'Todavía nadie sumó puntos en esta temporada. Completá una misión ONLINE y abrí el ranking.' : 'Todavía ningún Gremio sumó puntos.')))}
    ${pages > 1 ? `<div class="row" style="margin-top:12px"><button class="btn small" data-on="page" data-arg="-1" ${r.page ? '' : 'disabled'}>Anterior</button>
      <span class="muted">${r.page + 1} de ${pages}</span><button class="btn small" data-on="page" data-arg="1" ${r.page + 1 < pages ? '' : 'disabled'}>Siguiente</button></div>` : ''}</div>`;
}

const onHunterRow = (h) => `<button class="item onrow ${h.is_me ? 'me' : ''}" data-on="hunter" data-arg="${esc(h.username)}">
  <b class="onpos ${h.pos <= 3 ? 'gold' : ''}">${h.pos}</b>${onIco(h.avatar)}
  <span class="info"><b>${esc(h.display_name)}</b>${h.is_me ? '<span class="tag">Vos</span>' : ''}<span class="desc">@${esc(h.username)}${h.guild_name ? ` · ${ON_ICONS[h.guild_emblem]} ${esc(h.guild_name)}` : ''}</span></span>
  <span class="onpts"><b>${onNum(h.points)}</b><span class="desc">${h.hunter_rank.length === 1 ? 'Rango ' : ''}${h.hunter_rank}</span></span></button>`;

const onGuildRow = (g) => `<button class="item onrow ${g.is_mine ? 'me' : ''}" data-on="guild" data-arg="${g.id}">
  <b class="onpos ${g.pos <= 3 ? 'gold' : ''}">${g.pos}</b>${onIco(g.emblem)}
  <span class="info"><b>${esc(g.name)}</b>${g.is_mine ? '<span class="tag">Tu Gremio</span>' : ''}<span class="desc">Nivel ${g.level} · ${g.members} de 30</span></span>
  <span class="onpts"><b>${onNum(g.points)}</b><span class="desc">puntos</span></span></button>`;

function viewMyPosition(active) {
  const st = onGet('standing', () => onRpc('get_my_standing'));
  return `<div class="win"><div class="win-title">Tu posición</div>${onState(st, () => {
    const s = st.data, now = s.seasons.find((x) => x.active);
    return `<div class="row"><span class="label">${active ? esc(active.name) : 'Temporada actual'}</span><b>${now ? `#${onNum(now.pos)} · ${onNum(now.points)} pts` : 'Sin puntos todavía'}</b></div>
      <div class="row"><span class="label">Global</span><b>${s.pos ? `#${onNum(s.pos)} · ${onNum(s.points)} pts` : 'Sin puntos todavía'}</b></div>
      <div class="row"><span class="label">Rango verificado</span><b class="gold">${s.rank}</b></div>`;
  })}</div>`;
}

function viewRankHistory() {
  const st = onGet('standing', () => onRpc('get_my_standing'));
  return `<div class="win"><div class="win-title">Tus temporadas</div>${onState(st, () => (st.data.seasons.length ? st.data.seasons.map((s) => `<div class="item"><b class="onpos ${s.pos <= 3 ? 'gold' : ''}">${s.pos}</b>
    <div class="info"><b>${esc(s.name)}</b><div class="desc">${s.active ? 'En curso' : 'Puesto final'} · ${onNum(s.points)} puntos</div></div>
    <button class="btn small" data-on="season" data-arg="${s.active ? 'current' : s.id}">Ver tabla</button></div>`).join('') : onEmpty('Tu primera temporada aparece cuando completes una misión ONLINE.')))}</div>`;
}
