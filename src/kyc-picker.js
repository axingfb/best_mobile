import {sheet} from './frame.js';
import {escapeText as esc} from './html.js';
import {documents, idTypes, todayInManila} from './kyc-model.js';

const regions = new Intl.DisplayNames(['en'], {type:'region'});
const countries = (`AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
  CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
  GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP
  KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
  NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
  TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW`)
  .split(/\s+/).map(code => regions.of(code)).sort((a,b) => a.localeCompare(b,'en'));
const months = 'January February March April May June July August September October November December'.split(' ');

function birthPicker(host, value, choose) {
  const [thisYear, thisMonth, today] = todayInManila().split('-').map(Number);
  let [year, month, day] = value ? value.split('-').map(Number) : [];
  const pad = n => String(n).padStart(2,'0');
  const lastMonth = () => year === thisYear ? thisMonth : 12;
  const lastDay = () => year === thisYear && month === thisMonth ? today : new Date(Date.UTC(year, month, 0)).getUTCDate();
  function render(view) {
    const labels = [year || 'Year', months[month-1] || 'Month', day || 'Day'];
    const count = view === 0 ? thisYear - 1900 + 1 : view === 1 ? 12 : new Date(Date.UTC(year, month, 0)).getUTCDate();
    const selected = [year, month, day][view];
    const options = Array.from({length:count}, (_, i) => {
      const n = view === 0 ? thisYear - i : i + 1;
      const disabled = (view === 1 && n > lastMonth()) || (view === 2 && n > lastDay());
      return `<button type="button" data-part="${n}" aria-pressed="${n === selected}" ${disabled ? 'disabled' : ''}>${view === 1 ? months[i] : n}</button>`;
    });
    host.innerHTML = `<div class="kyc-date-tabs">${labels.map((label,i) => `<button data-view="${i}" aria-pressed="${i === view}"
      ${i === 1 && !year || i === 2 && !month ? 'disabled' : ''}>${label}</button>`).join('')}</div>
      ${view === 2 ? '<div class="tx-weekdays">' + ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => '<span>'+d+'</span>').join('') + '</div>' : ''}
      <div class="kyc-date-grid" data-group="${view}" style="--start:${view === 2 ? new Date(Date.UTC(year,month-1,1)).getUTCDay()+1 : 1}">${options.join('')}</div>`;
    const grid = host.lastElementChild;
    const anchor = grid.querySelector('[aria-pressed=true]') || (view === 0 && grid.querySelector('[data-part="2000"]'));
    if (anchor) {
      const rows = Math.floor(grid.clientHeight / anchor.offsetHeight);
      grid.scrollTop = anchor.offsetTop - Math.floor(rows / 2) * anchor.offsetHeight;
    }
    host.querySelector('[data-view][aria-pressed=true]').focus({preventScroll:true});
    host.onclick = ({target}) => {
      if (target.hasAttribute('data-view')) return render(Number(target.dataset.view));
      if (!target.hasAttribute('data-part')) return;
      const n = Number(target.dataset.part);
      if (view === 0) {
        year = n;
        if (month > lastMonth()) month = undefined;
        if (!month || day > lastDay()) day = undefined;
        render(1);
      } else if (view === 1) {
        month = n;
        if (day > lastDay()) day = undefined;
        render(2);
      } else choose('birth', year + '-' + pad(month) + '-' + pad(n));
    };
  }
  render(value ? 2 : 0);
}

export function mountKycPicker(overlay, ctx, choose) {
  const {field, photo} = ctx.params;
  const {draft, submission} = ctx.state.kyc;
  const record = ctx.personalStep === 'kyc-approved' ? submission : draft;
  const title = photo ? documents(record.type).find(([key]) => key === photo)?.[1] :
    {type:'ID Type', nationality:'Nationality', birth:'Date of Birth'}[field];
  const panel = (body, bottom = false) => {
    overlay.innerHTML = '<div class="backdrop" aria-hidden="true" data-action="close"></div>' +
      sheet(title, body, bottom ? 'kyc-options' : 'kyc-preview', 1);
    return overlay.querySelector('.sheet-body');
  };
  if (photo) {
    if (!record.photos[photo]) { queueMicrotask(() => ctx.back()); return; }
    panel(`<img class="kyc-full-photo" src="${esc(record.photos[photo])}" alt="${title}">`);
    return;
  }
  if (field === 'birth') {
    birthPicker(panel('<div class="kyc-birth"></div>').firstElementChild, draft.birth, choose);
    return;
  }
  const search = field === 'nationality';
  const options = search ? countries : idTypes;
  const host = panel(`${search ? '<input class="kyc-control" type="search" aria-label="Search countries" placeholder="Search countries">' : ''}
    <div class="kyc-options">${options.map((label,i) => `<button type="button" data-option="${i}" aria-pressed="${label === draft[field]}">
      ${esc(label)}${label === draft[field] ? ctx.icon('check',18) : ''}</button>`).join('')}
      <p hidden>No results found</p></div>`, !search);
  const list = host.querySelector('.kyc-options');
  const current = list.querySelector('[aria-pressed=true]');
  if (current) list.scrollTop = current.offsetTop - list.clientHeight / 2;
  host.querySelector('input')?.addEventListener('input', ({target}) => {
    const text = target.value.trim().toLowerCase();
    for (const item of list.querySelectorAll('button')) item.hidden = !item.textContent.toLowerCase().includes(text);
    list.lastElementChild.hidden = !!list.querySelector('button:not([hidden])');
    list.scrollTop = 0;
  });
  list.addEventListener('click', event => {
    const option = event.target.closest('button');
    if (option) choose(field, options[option.dataset.option]);
  });
}
