import React, { useRef, useState } from "react";
import { Check, ChevronDown, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { languages } from "./Core";

const choices = ["All", ...languages];
const canonical = text => choices.find(x => x.toLowerCase() === text.trim().toLowerCase())
  || text.trim().replace(/ +/g," ") || "All";

function Language({ value, change }) {
  const input = useRef(null);
  const [open, show] = useState(false);
  const [index, move] = useState(-1);
  const [typing, type] = useState(false);
  const query = typing ? value.trim().toLowerCase() : "";
  const matches = choices.filter(x => x.toLowerCase().includes(query));
  const options = query && !matches.some(x => x.toLowerCase() === query)
    ? [...matches, value.trim()] : matches;
  function select(v) {
    change(canonical(v));
    type(false);
    show(false);
    move(-1);
    input.current.focus();
    input.current.select();
  }
  return <div className="language-picker" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) { show(false); move(-1); }
  }}>
    <label htmlFor="language-text">Language <span aria-hidden="true">Type or select</span></label>
    <div className="language-input">
      <Search size={16}/>
      <input id="language-text" ref={input} role="combobox" autoComplete="off" spellCheck={false}
        placeholder="Type any GitHub language" value={value} maxLength={60}
        aria-expanded={open} aria-controls={open ? "language-options" : undefined} aria-autocomplete="list"
        aria-activedescendant={open && index >= 0 ? "lang-"+index : undefined}
        onFocus={e => { e.target.select(); type(false); }} onClick={e => { if (!open) e.target.select(); show(true); }}
        onChange={e => { change(e.target.value); type(true); move(-1); show(true); }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); show(false); move(-1); }
          if (e.key === "Enter" && open) {
            e.preventDefault();
            select(options[index] || value);
          }
          if (["ArrowDown","ArrowUp"].includes(e.key)) {
            e.preventDefault();
            const next = index < 0 ? (e.key === "ArrowDown" ? 0 : options.length-1)
              : (index + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length;
            show(true); move(next);
            requestAnimationFrame(() => document.getElementById("lang-"+next)?.scrollIntoView({block:"nearest"}));
          }
        }}/>
      <button type="button" aria-label={value && value !== "All" ? "Clear language" : "Show languages"}
        onClick={() => {
          if (value && value !== "All") { change(""); type(false); show(true); }
          else show(!open);
          move(-1); input.current.focus(); input.current.select();
        }}>{value && value !== "All" ? <X/> : <ChevronDown/>}</button>
    </div>
    {open && <div id="language-options" role="listbox" aria-label="Languages" className="language-options">
      {options.map((x,i) => <div key={x} id={"lang-"+i} role="option" aria-selected={index===i} tabIndex={-1}
        onMouseDown={e=>e.preventDefault()} onClick={()=>select(x)}>
        {choices.includes(x) ? (x === "All" ? "All languages" : x) : "Use “"+x+"”"}
        {choices.includes(x) && x === value && <Check size={15}/>}
      </div>)}
    </div>}
  </div>;
}

export function IssueFilters({ initial, defaults, busy, submit, local, snapshot }) {
  const [f, set] = useState(initial);
  const [error, warn] = useState("");
  const update = patch => { set(old => ({ ...old, ...patch })); warn(""); };
  function apply(e) {
    e.preventDefault();
    const language = canonical(f.language);
    if (!/^[\p{L}\p{N}.+#][\p{L}\p{N} .+#_*-]{0,59}$/u.test(language))
      return warn("Enter a language name, such as C++, F# or Visual Basic .NET.");
    const target = f.target.trim().replace(/^https?:\/\/github\.com\//i,"").replace(/^@/,"").replace(/\/$/,"");
    if (target && !/^[a-z\d-]+(?:\/[\w.-]+)?$/i.test(target))
      return warn("Use an organization or owner/repository, for example vitejs/vite.");
    submit({...f, language, target});
  }
  return <form className="issue-filters" onSubmit={apply}>
    <div className="filter-heading"><SlidersHorizontal/><h2 id="filter-title">Filter issues</h2></div>
    <div className="filter-body">
      <Language value={f.language} change={language => update({ language })}/>
      <div className="quick-langs">{["All","TypeScript","Python","Go","Rust","C++"].map(x =>
        <button key={x} type="button" aria-pressed={x===f.language} onClick={() => update({language:x})}>{x}</button>)}</div>
      <div className="filter-pair">
        {[["level","Difficulty",["All","easy","medium","hard"]],
          ["experience","Experience",["all","beginner","intermediate","advanced"]]].map(([id,label,items])=>
          <label key={id}>{label}<select value={f[id]} onChange={e => update({[id]:e.target.value})}>
            {items.map(x=><option value={x} key={x}>{x[0].toUpperCase()+x.slice(1)}</option>)}
          </select></label>)}
      </div>
      <fieldset disabled={!!f.target.trim()}><legend>Search in</legend>
        <div className="source-tabs">{[["latest","All GitHub"],["popular","Big projects"],["gsoc","GSoC"]].map(([id,label])=>
          <button type="button" key={id} aria-pressed={id===f.scope} onClick={()=>update({scope:id})}>{label}</button>)}</div>
      </fieldset>
      <label>Organization or repository <span>{f.target.trim() ? "Overrides search scope" : "Optional"}</span>
        <input value={f.target} placeholder="vercel or vercel/next.js" onChange={e=>update({target:e.target.value})}/>
      </label>
      <label className="filter-toggle"><input type="checkbox" checked={f.unassigned} onChange={e=>update({unassigned:e.target.checked})}/>Unassigned with no linked PR</label>
      {error && <p role="alert">{error}</p>}
    </div>
    <div className="filter-actions">
      <button type="button" className="reset-filters" onClick={()=>update(defaults)}><RotateCcw/>Reset</button>
      <button className="btn" type="button" onClick={()=>local({...f,language:canonical(f.language)})}>
        {snapshot ? "Filter snapshot" : "Apply difficulty"}</button>
      <button className="primary" disabled={!!busy}><Search/>Search GitHub</button>
    </div>
  </form>;
}
