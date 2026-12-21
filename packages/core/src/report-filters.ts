// The offline report runs without a framework or network access.
export const filterStyle = `
.filter-summary,.switch-set{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.filter-summary{padding:10px 12px;border:1px solid var(--l);border-radius:var(--r);background:var(--s);margin-bottom:18px;font-size:14px}
#overview-filters{position:sticky;top:8px;z-index:2}
#result-filters{margin:12px}
.filter-summary button,.switch-set button{padding:6px 11px;font-size:13px;font-weight:600;min-height:34px}
.filter-summary .chip,.chart-button[aria-pressed=true]{background:#edf3ff;border-color:#4466bb;color:#183974}
.filter-summary .chip{overflow-wrap:anywhere;white-space:normal;max-width:100%}
.filter-summary .count{margin-left:auto;font-variant-numeric:tabular-nums}
.filter-summary .jump,.filter-summary .jump:hover{background:#244cac;color:white;border-color:#244cac}
.filter-summary .conflict{width:100%;display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 12px;background:#fff6e2;color:#784700;border-radius:6px}
.conflict button{margin-left:auto;color:inherit;background:transparent;border-color:transparent;text-decoration:underline}
.chart-button[aria-pressed=true] .chart-label-text:before{content:"✓ ";color:#244cac;font-weight:bold}
.chart-button:hover .chart-label-text{text-decoration:underline;text-underline-offset:3px}
.priority-list .priority-item{display:flex;flex-direction:column;align-items:flex-start}
.priority-item .open-rule{margin-top:auto;padding-top:12px;color:#234da9;font-size:14px;font-weight:700}
.switch-set{gap:2px;background:#e8edf5;border-radius:10px;padding:3px;width:fit-content}
.switch-set button{border:0;background:transparent;color:#435370;border-radius:7px}
.switch-set button[aria-pressed=true]{background:white;color:#183974;box-shadow:0 1px 3px #18397426}
#issues-view,#overview-filters{scroll-margin-top:16px}
@media(prefers-reduced-motion:no-preference){.switch-set button,.chart-button,.priority-item{transition:background-color .16s ease-out,border-color .16s ease-out,box-shadow .16s ease-out}.priority-item .open-rule{transition:transform .18s ease-out}.priority-item:hover .open-rule{transform:translateX(3px)}}
@media(max-width:700px){#overview-filters{position:static}.filter-summary button,.switch-set button{min-height:44px}}
@media print{.filter-summary,.switch-set,.open-rule{display:none!important}}
`;

export const filterScript = `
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
        const modes=document.createElement("div");modes.className="switch-set";
        for(const mode of [false,true]){
          const title=mode?(uk?"Частка":"Share"):(uk?"Кількість":"Count");
          const toggle=filterButton(modes,title,()=>{
            percentages=mode;renderAnalytics();syncChartButtons();updateFilters();
            panel.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
          });
          toggle.setAttribute("aria-pressed",String(mode===percentages));
        }
        panel.append(modes);
      }
      for(const field of active){
        const chip=filterButton(panel,label(field)+" ×",()=>{remove(field);panel.querySelector("button")?.focus({preventScroll:true})},"chip");
        chip.setAttribute("aria-label",(uk?"Зняти ":"Remove ")+label(field));
      }
      if(active.length)filterButton(panel,uk?"Скинути всі":"Clear all",()=>{applySnapshot(null);render()});
      const count=document.createElement("strong");count.className="count";
      count.textContent=number(lastFiltered.length)+" "+text.of+" "+number(report.issues.length);
      panel.append(count);
      if(overview&&lastFiltered.length)filterButton(panel,uk?"До результатів →":"View issues →",()=>{savedFilters=null;navigateResults()},"jump");
      if(!overview&&savedFilters)filterButton(panel,uk?"↶ Повернути попередні фільтри":"↶ Restore previous filters",()=>{
        applySnapshot(savedFilters);savedFilters=null;render();navigateResults(true);
      });
      if(!lastFiltered.length&&active.length){
        const warning=document.createElement("div");warning.className="conflict";
        warning.textContent=uk?"За цими фільтрами нічого не знайдено.":"No issues match these filters.";
        const canRecover=severity.value&&rule.value&&report.issues.some(issue=>issue.rule===rule.value)&&!report.issues.some(issue=>issue.rule===rule.value&&issue.severity===severity.value);
        if(canRecover)filterButton(warning,(uk?"Зняти ":"Remove ")+label(severity),()=>{remove(severity);if(overview&&lastFiltered.length)navigateResults()});
        panel.append(warning);
      }
    }
  }
`.replace(/^ +/gm, "");
