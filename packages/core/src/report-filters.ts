import { icons } from "./report-icons.js";
// The offline report runs without a framework or network access.
export const filterStyle = `
.finder{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;background:var(--s);margin-bottom:18px;font-size:14px}
#overview-filters{position:sticky;top:8px;z-index:2}
#result-filters{margin:12px}
.finder button,.modes button{padding:6px 11px;font-size:13px;font-weight:600;min-height:34px}
.finder .chip,.chart-button[aria-pressed=true]{background:#e2ebff;color:#183974}
.finder .chip{overflow-wrap:anywhere;white-space:normal;max-width:100%}
.finder .count{margin-left:auto;font-variant-numeric:tabular-nums}
.finder .jump{background:#244cac;color:white}
.finder .conflict{width:100%;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;background:#fff6e2;color:#784700;border-radius:6px}
.conflict button{margin-left:auto;color:inherit;background:transparent;border-color:transparent;text-decoration:underline}
.glyph{height:1.2em;width:1.2em;vertical-align:-.22em;margin-right:.42em;pointer-events:none}
.glyph path+path{stroke:#ed5037}
[aria-selected=true] .glyph path,.modes .glyph path{stroke:currentColor}
.chart-label-text .glyph{display:none}
[aria-pressed=true] .chart-label-text .glyph{display:inline}
.finder button,.tabs button,.actions button{border:none}
.finder button:hover,.tabs button:hover,.actions button:hover{background:var(--w)}
.finder .jump:hover{background:#193f99}
.priority-item strong{display:flex;align-items:flex-start;line-height:1.35}
.priority-item strong .glyph{flex:none;margin-top:1px}
.chart-title h3{line-height:1.3}
@media(prefers-reduced-motion:no-preference){
  [aria-selected=true] .glyph,[aria-pressed=true] .glyph{animation:confirm .28s cubic-bezier(.2,.8,.25,1)}
  .modes:before,.priority-item .open-rule{transition:transform .23s cubic-bezier(.2,.8,.2,1)}
  .priority-item:hover .open-rule{transform:translateX(3px)}
  @keyframes confirm{0%{transform:scale(.81)}56%{transform:scale(1.05)}100%{transform:scale(1)}}
}
.priority-list .priority-item{display:flex;flex-direction:column;align-items:flex-start}
.priority-item .open-rule{margin-top:auto;padding-top:12px;color:#234da9;font-size:14px;font-weight:700}
.modes{gap:2px;display:grid;grid-template-columns:1fr 1fr;position:relative;isolation:isolate;background:#e8edf5;border-radius:10px;padding:3px;width:fit-content}
.modes button{border:0;background:transparent;color:#435370;border-radius:7px}
.modes button[aria-pressed=true]{color:#183974}
.modes:before{content:"";position:absolute;inset:3px 50% 3px 3px;border-radius:7px;background:white;box-shadow:0 1px 3px #18397426;z-index:-1}
.modes:has(button:last-child[aria-pressed=true]):before{transform:translateX(100%)}

#issues-view,#overview-filters{scroll-margin-top:16px}

@media(max-width:700px){#overview-filters{position:static}.finder button,.modes button{min-height:44px}}
@media print{.finder,.modes,.open-rule{display:none!important}}
`;

export const filterScript = `
  const paths=${JSON.stringify(icons)};
  function mark(el,key){
    const node=tag=>document.createElementNS("http://www.w3.org/2000/svg",tag),svg=node("svg");
    for(const [k,v] of Object.entries({class:"glyph",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":true}))svg.setAttribute(k,v);
    for(const d of paths[key].split("|")){
      const line=node("path");line.setAttribute("d",d);svg.append(line)
    }
    el.prepend(svg);
  }
  function reveal(el,dir=0){
    if(!el?.animate||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    el.getAnimations().forEach(a=>a.cancel());
    el.animate([{opacity:.4,transform:"translate("+dir*14+"px,"+(dir?0:8)+"px)"},{opacity:1,transform:"none"}],{duration:245,easing:"cubic-bezier(.18,.75,.22,1)"});
  }
  const fields=[severity,rule,template,owner,search,scope,exclude,groupSize];
  let savedFilters=null,percentages=false;
  function snapshot(){
    return {values:fields.map(el=>el.value),activeTab,exactIssueUrl,currentPage,preferGroups};
  }
  function applySnapshot(state){
    clearTimeout(searchTimer);
    fields.forEach((el,i)=>el.value=state?.values[i]??(el===groupSize?"0":""));
    exactIssueUrl=state?.exactIssueUrl??null;
    setActiveTab(state?.activeTab??"");
    currentPage=state?.currentPage??1;
    preferGroups=state?.preferGroups??true;
  }
  function navigateResults(overview=false){
    document.querySelector(overview?'[data-view="overview"]':'[data-view="issues"]').click();
    const target=byId(overview?"overview-filters":"issues-view");
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"start"});
  }
  function openPriority(value){
    savedFilters=snapshot();
    applySnapshot(null);
    rule.value=value;
    render();
    navigateResults();
  }
  function filterButton(parent,label,click,style=""){
    const button=document.createElement("button");
    button.type="button";button.className=style;button.textContent=label;
    button.addEventListener("click",click);parent.append(button);return button;
  }
  function updateFilters(){
    const uk=locale==="uk",text=copy();
    const active=fields.filter(el=>el.value&&(el!==groupSize||(!groupBox.hidden&&el.value!=="0")));
    if(activeTab)active.push(null);
    const label=el=>!el?text.tabs[activeTab]:el===exclude?(uk?"Без ":"Exclude ")+el.value:el.selectedOptions?.[0]?.textContent||el.value;
    const remove=el=>{
      if(!el)setActiveTab("");
      else{el.value=el===groupSize?"0":"";if(el===search)exactIssueUrl=null}
      currentPage=1;render();
    };
    for(const id of ["overview-filters","result-filters"]){
      const panel=byId(id),overview=id==="overview-filters";
      panel.replaceChildren();
      panel.hidden=!report.issues.length||(!overview&&!active.length&&!savedFilters);
      if(panel.hidden)continue;
      if(overview){
        const modes=document.createElement("div");modes.className="modes";
        for(const mode of [false,true]){
          const title=mode?(uk?"Частка":"Share"):(uk?"Кількість":"Count");
          const toggle=filterButton(modes,title,()=>{
            percentages=mode;renderAnalytics();syncChartButtons();for(const b of modes.children)b.setAttribute("aria-pressed",String(b===toggle));reveal(document.querySelector(".analytics-grid"));
            panel.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
          });
          mark(toggle,mode?"share":"count");toggle.setAttribute("aria-pressed",String(mode===percentages));
        }
        panel.append(modes);if(active.length)mark(panel,"filter");
      }
      for(const field of active){
        const chip=filterButton(panel,label(field)+" ×",()=>{remove(field);panel.querySelector("button")?.focus({preventScroll:true})},"chip");
        chip.setAttribute("aria-label",(uk?"Прибрати фільтр «"+label(field)+"»":"Remove “"+label(field)+"” filter"));
      }
      if(active.length)filterButton(panel,uk?"Скинути всі":"Clear all",()=>{applySnapshot(null);render()});
      const count=document.createElement("strong");count.className="count";
      count.textContent=number(lastFiltered.length)+" "+text.of+" "+number(report.issues.length);
      panel.append(count);
      if(overview&&lastFiltered.length)filterButton(panel,uk?"До результатів →":"View issues →",()=>{savedFilters=null;navigateResults()},"jump");
      if(!overview&&savedFilters)mark(filterButton(panel,uk?"Повернути попередні фільтри":"Restore previous filters",()=>{
        applySnapshot(savedFilters);savedFilters=null;render();navigateResults(true);
      }),"undo");
      if(!lastFiltered.length&&active.length){
        const warning=document.createElement("div");warning.className="conflict";
        warning.textContent=uk?"За цими фільтрами нічого не знайдено.":"No issues match these filters.";
        const canRecover=severity.value&&rule.value&&report.issues.some(issue=>issue.rule===rule.value)&&!report.issues.some(issue=>issue.rule===rule.value&&issue.severity===severity.value);
        if(canRecover)filterButton(warning,(uk?"Прибрати фільтр «"+label(severity)+"»":"Remove “"+label(severity)+"” filter"),()=>{remove(severity);if(overview&&lastFiltered.length)navigateResults()});
        panel.append(warning);
      }
    }
  }
`.replace(/^ +/gm, "");
