"use client"
import { useState, useEffect, useMemo, useCallback } from "react"
import { supabase } from "@/lib/supabase"
import { Category, Expense, DirectPayment, MonthConfig, Forecast, Contribution, Deduction, MN, PAYMENTS, SUBS, COLE_GROUPS, NAFTA_GROUPS, CAT_ICONS, CAT_COLORS, CAT_BG, fmt, fmt0, mkKey } from "@/lib/types"

export default function Page() {
  return <App/>
}

function App() {
  const [tab, setTab] = useState("dashboard")
  const [currentMonth, setCurrentMonth] = useState(mkKey(2026,4))
  const [categories, setCategories] = useState<Category[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [months, setMonths] = useState<MonthConfig[]>([])
  const [directPayments, setDirectPayments] = useState<DirectPayment[]>([])
  const [forecasts, setForecasts] = useState<Forecast[]>([])
  const [contributions, setContributions] = useState<Contribution[]>([])
  const [deductions, setDeductions] = useState<Deduction[]>([])
  const [expanded, setExpanded] = useState<Record<string,boolean>>({})
  const [ready, setReady] = useState(false)

  useEffect(() => {
    Promise.all([
      supabase.from("categories").select("*").order("display_order"),
      supabase.from("expenses").select("*"),
      supabase.from("months").select("*"),
      supabase.from("direct_payments").select("*"),
      supabase.from("forecasts").select("*"),
      supabase.from("contributions").select("*"),
      supabase.from("deductions").select("*"),
    ]).then(([c,e,m,d,f,co,de]) => {
      if(c.data) setCategories(c.data)
      if(e.data) setExpenses(e.data)
      if(m.data) setMonths(m.data)
      if(d.data) setDirectPayments(d.data)
      if(f.data) setForecasts(f.data)
      if(co.data) setContributions(co.data)
      if(de.data) setDeductions(de.data)
      setReady(true)
    })
  }, [])

  const mc = useMemo(() => {
    const found = months.find(m=>m.id===currentMonth)
    if(found) return found
    const [y,m] = currentMonth.split("-").map(Number)
    return {id:currentMonth,year:y,month:m,exchange_rate:40.55,gordo_bruto:275000,pool_total:0}
  }, [months, currentMonth])

  const monthExp = useMemo(()=>expenses.filter(e=>e.month_id===currentMonth), [expenses, currentMonth])
  const totUYU = useMemo(()=>monthExp.filter(e=>e.currency==="UYU").reduce((s,e)=>s+Number(e.amount),0), [monthExp])
  const totUSD = useMemo(()=>monthExp.filter(e=>e.currency==="USD").reduce((s,e)=>s+Number(e.amount),0), [monthExp])

  // Pool calculation: use contributions if available, else fall back to month config
  const getMonthPool = useCallback((monthId: string) => {
    const mContribs = contributions.filter(c=>c.month_id===monthId)
    if(mContribs.length > 0) {
      return mContribs.reduce((s,c) => s + Number(c.usd_amount)*Number(c.exchange_rate) + Number(c.pesos_amount), 0)
    }
    const mc = months.find(m=>m.id===monthId)
    return mc ? Number(mc.pool_total) : 0
  }, [contributions, months])

  const pool = useMemo(() => {
    let run=0
    months.filter(m=>m.id<currentMonth).sort((a,b)=>a.id.localeCompare(b.id)).forEach(m=>{
      const mE = expenses.filter(e=>e.month_id===m.id&&e.currency==="UYU").reduce((s,e)=>s+Number(e.amount),0)
      run += getMonthPool(m.id) - mE
    })
    return getMonthPool(currentMonth)+run
  }, [months, expenses, currentMonth, getMonthPool])

  const saldo = pool - totUYU

  const catData = useMemo(() => {
    const ct: Record<string,{uyu:number;usd:number;items:{sub:string;desc:string;cur:string;amt:number}[]}> = {}
    monthExp.forEach(e => {
      if(!ct[e.category_id]) ct[e.category_id]={uyu:0,usd:0,items:[]}
      const a=Number(e.amount)
      if(e.currency==="UYU") ct[e.category_id].uyu+=a; else ct[e.category_id].usd+=a
      ct[e.category_id].items.push({sub:e.subcategory,desc:e.description,cur:e.currency,amt:a})
    })
    return ct
  }, [monthExp])

  const aportes = useMemo(() => {
    let t50=0,t60=0
    const cm = Object.fromEntries(categories.map(c=>[c.id,c]))
    monthExp.filter(e=>e.currency==="UYU").forEach(e=>{
      const c=cm[e.category_id]; if(!c) return
      if(c.split==="50/50") t50+=Number(e.amount); else t60+=Number(e.amount)
    })
    return {t50,t60,g50:t50*.5,g60:t60*.6,gT:t50*.5+t60*.6,n50:t50*.5,n60:t60*.4,nT:t50*.5+t60*.4}
  }, [monthExp, categories])

  const avg3 = useMemo(() => {
    const [y,m]=currentMonth.split("-").map(Number)
    const av: Record<string,number>={}
    for(let i=0;i<3;i++){
      let pm=m-1-i,py=y; while(pm<1){pm+=12;py--}
      expenses.filter(e=>e.month_id===mkKey(py,pm)&&e.currency==="UYU").forEach(e=>{
        av[e.category_id]=(av[e.category_id]||0)+Number(e.amount)
      })
    }
    Object.keys(av).forEach(k=>{av[k]=Math.round(av[k]/3)})
    return av
  }, [expenses, currentMonth])

  const prevMonth = () => { const [y,m]=currentMonth.split("-").map(Number); setCurrentMonth(mkKey(m===1?y-1:y,m===1?12:m-1)) }
  const nextMonth = () => { const [y,m]=currentMonth.split("-").map(Number); setCurrentMonth(mkKey(m===12?y+1:y,m===12?1:m+1)) }

  const ensureMonth = useCallback(async (mk: string) => {
    if(months.find(m=>m.id===mk)) return
    const [y,m]=mk.split("-").map(Number)
    const {data}=await supabase.from("months").insert({id:mk,year:y,month:m}).select().single()
    if(data) setMonths(prev=>[...prev,data])
  }, [months])

  const addExpense = useCallback(async (catId:string, sub:string, desc:string, currency:string, amount:number, payment:string, installments:number, startingInstallment:number) => {
    if(installments > 1) {
      // Create one expense per installment month
      const cuotaAmt = Math.round(amount / installments * 100) / 100
      const [y,m] = currentMonth.split("-").map(Number)
      const newExps: Expense[] = []
      for(let i = startingInstallment - 1; i < installments; i++) {
        let em = m + 1 + (i - (startingInstallment - 1)), ey = y
        while(em > 12) { em -= 12; ey++ }
        const mk = mkKey(ey, em)
        await ensureMonth(mk)
        const cuotaDesc = `${desc} (${i+1}/${installments})`
        const {data} = await supabase.from("expenses").insert({
          month_id:mk, category_id:catId, subcategory:sub, description:cuotaDesc,
          currency, amount:cuotaAmt, payment_method:payment
        }).select().single()
        if(data) newExps.push(data)
      }
      setExpenses(prev=>[...prev,...newExps])
      return true
    } else {
      await ensureMonth(currentMonth)
      const {data,error}=await supabase.from("expenses").insert({
        month_id:currentMonth,category_id:catId,subcategory:sub,description:desc,currency,amount,payment_method:payment
      }).select().single()
      if(data) setExpenses(prev=>[...prev,data])
      return !error
    }
  }, [currentMonth, ensureMonth])

  const deleteExpense = useCallback(async (id:string) => {
    await supabase.from("expenses").delete().eq("id",id)
    setExpenses(prev=>prev.filter(e=>e.id!==id))
  }, [])

  const updateExpense = useCallback(async (id:string, updates: Partial<{category_id:string;subcategory:string;description:string;currency:string;amount:number;payment_method:string}>) => {
    const {data}=await supabase.from("expenses").update(updates).eq("id",id).select().single()
    if(data) setExpenses(prev=>prev.map(e=>e.id===id?data:e))
  }, [])

  const [editingExpense, setEditingExpense] = useState<Expense|null>(null)

  const saveForecast = useCallback(async (catId:string, subcat:string, amountUYU:number, amountUSD:number, targetMonth:string) => {
    const existing = forecasts.find(f=>f.month_id===targetMonth&&f.category_id===catId&&f.subcategory===(subcat||""))
    if(existing) {
      const {data}=await supabase.from("forecasts").update({estimated_amount:amountUYU,estimated_usd:amountUSD}).eq("id",existing.id).select().single()
      if(data) setForecasts(prev=>prev.map(f=>f.id===existing.id?data:f))
    } else {
      await ensureMonth(targetMonth)
      const {data}=await supabase.from("forecasts").insert({month_id:targetMonth,category_id:catId,subcategory:subcat||"",estimated_amount:amountUYU,estimated_usd:amountUSD}).select().single()
      if(data) setForecasts(prev=>[...prev,data])
    }
  }, [forecasts, ensureMonth])

  const toggleCat = (id:string) => setExpanded(p=>({...p,[id]:!p[id]}))
  const tabCls = (t:string) => `px-4 py-1.5 text-xs font-medium rounded-full cursor-pointer transition-all ${tab===t?"bg-[#2a3a4f] text-white":"text-[#6688aa] hover:text-white"}`

  if(!ready) return <div className="flex items-center justify-center min-h-screen text-gray-400">Cargando datos...</div>

  const sorted = categories.map(c=>{
    const d=catData[c.id]||{uyu:0,usd:0,items:[]}
    return {...c,total:d.uyu,usd:d.usd,items:d.items}
  }).filter(c=>c.total>0||c.usd>0).sort((a,b)=>(b.total+b.usd*Number(mc.exchange_rate))-(a.total+a.usd*Number(mc.exchange_rate)))
  const mx=sorted[0]?(sorted[0].total+sorted[0].usd*Number(mc.exchange_rate)):1

  const donutData = sorted.slice(0,5).map(c=>({id:c.id,name:c.name,val:c.total+c.usd*Number(mc.exchange_rate),color:CAT_COLORS[c.id]||"#888"}))
  const othersVal = sorted.slice(5).reduce((s,c)=>s+c.total+c.usd*Number(mc.exchange_rate),0)
  if(othersVal>0) donutData.push({id:"other",name:`Otros (${sorted.length-5})`,val:othersVal,color:"#D3D1C7"})
  const donutTotal = donutData.reduce((s,d)=>s+d.val,0)

  const [y,m]=currentMonth.split("-").map(Number)
  const monthForecasts = forecasts.filter(f=>f.month_id===currentMonth)

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-[#1a2332] px-4 pt-3 pb-5" style={{borderRadius:"0 0 16px 16px"}}>
        <div className="max-w-4xl mx-auto">
          <div className="flex justify-center gap-1 flex-wrap mb-3">
            {(["dashboard","add","forecast","aportes","history"] as const).map(t=>(
              <button key={t} className={tabCls(t)} onClick={()=>setTab(t)}>
                {t==="dashboard"?"Inicio":t==="add"?"+ Gasto":t==="forecast"?"Previsión":t==="aportes"?"Aportes":"Historial"}
              </button>
            ))}
          </div>
          <div className="flex justify-center items-center gap-2 mb-3">
            <button onClick={prevMonth} className="text-[#556677] hover:text-white text-lg px-2 cursor-pointer">←</button>
            <span className="text-white text-sm font-medium min-w-[120px] text-center">{MN[mc.month]} {mc.year}</span>
            <button onClick={nextMonth} className="text-[#556677] hover:text-white text-lg px-2 cursor-pointer">→</button>
          </div>
          <div className="text-center py-2">
            <div className="text-[11px] text-[#6688aa] uppercase tracking-widest">Gastos del mes</div>
            <div className="text-4xl font-medium text-white mt-1">${fmt(totUYU)}</div>
            <div className="text-sm text-[#6688aa] mt-1">
              Saldo <span className={saldo>=0?"text-green-400":"text-red-400"}>{saldo>=0?"+":""}${fmt(saldo)}</span>
              {" · "}Pool ${fmt(pool)} · TC {fmt(Number(mc.exchange_rate))}
              {totUSD>0 && <span> · U$S {fmt(totUSD)}</span>}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-3">
            {(()=>{
              const mContribs = contributions.filter(c=>c.month_id===currentMonth)
              const gordoC = mContribs.find(c=>c.person==="gordo")
              const natC = mContribs.find(c=>c.person==="nat")
              const gordoAporte = gordoC ? Number(gordoC.usd_amount)*Number(gordoC.exchange_rate)+Number(gordoC.pesos_amount) : Number(mc.gordo_bruto)
              const natAporte = natC ? Number(natC.usd_amount)*Number(natC.exchange_rate)+Number(natC.pesos_amount) : Number(mc.pool_total)-Number(mc.gordo_bruto)
              const poolTotal = getMonthPool(currentMonth)
              const gordoDed = deductions.filter(d=>d.month_id===currentMonth&&d.person==="gordo").reduce((s,d)=>s+Number(d.amount),0)
              const natDed = deductions.filter(d=>d.month_id===currentMonth&&d.person==="nat").reduce((s,d)=>s+Number(d.amount),0)
              return(<>
                <div className="bg-[#243040] rounded-xl px-3 py-2.5 text-center">
                  <div className="text-[10px] text-[#556677] uppercase tracking-wider">Gordo aporta</div>
                  <div className="text-base font-medium text-[#c8d8e8]">${fmt(gordoAporte)}</div>
                  {gordoDed>0&&<div className="text-[9px] text-[#556677]">Giro BBVA: ${fmt(gordoAporte-gordoDed)}</div>}
                </div>
                <div className="bg-[#243040] rounded-xl px-3 py-2.5 text-center">
                  <div className="text-[10px] text-[#556677] uppercase tracking-wider">Nat aporta</div>
                  <div className="text-base font-medium text-[#c8d8e8]">${fmt(natAporte)}</div>
                  {natDed>0&&<div className="text-[9px] text-[#556677]">Giro BBVA: ${fmt(natAporte-natDed)}</div>}
                </div>
                <div className="bg-[#243040] rounded-xl px-3 py-2.5 text-center">
                  <div className="text-[10px] text-[#556677] uppercase tracking-wider">Pool total</div>
                  <div className="text-base font-medium text-[#c8d8e8]">${fmt(poolTotal)}</div>
                </div>
              </>)
            })()}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-4">
        {tab==="dashboard"&&(<>
          <div className="mb-3">
            <div className="text-[11px] text-gray-400 uppercase tracking-widest mb-2">Distribución del gasto</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-blue-50 rounded-xl p-3">
                <div className="text-xs font-medium text-blue-700 mb-2">Gordo (60%)</div>
                <div className="h-1.5 rounded bg-blue-100 mb-2"><div className="h-full rounded bg-blue-500" style={{width:"60%"}}/></div>
                <div className="flex justify-between text-[11px] text-blue-500"><span>50/50</span><span className="font-medium">${fmt(aportes.g50)}</span></div>
                <div className="flex justify-between text-[11px] text-blue-500"><span>60/40</span><span className="font-medium">${fmt(aportes.g60)}</span></div>
                <div className="text-base font-medium text-blue-900 mt-1">${fmt(aportes.gT)}</div>
              </div>
              <div className="bg-pink-50 rounded-xl p-3">
                <div className="text-xs font-medium text-pink-700 mb-2">Nat (40%)</div>
                <div className="h-1.5 rounded bg-pink-100 mb-2"><div className="h-full rounded bg-pink-400" style={{width:"40%"}}/></div>
                <div className="flex justify-between text-[11px] text-pink-500"><span>50/50</span><span className="font-medium">${fmt(aportes.n50)}</span></div>
                <div className="flex justify-between text-[11px] text-pink-500"><span>60/40</span><span className="font-medium">${fmt(aportes.n60)}</span></div>
                <div className="text-base font-medium text-pink-900 mt-1">${fmt(aportes.nT)}</div>
              </div>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-medium mb-3">Gastos por categoría</h3>
            {donutTotal>0 && (
              <div className="flex items-center gap-5 mb-4 pb-4 border-b border-gray-100">
                <svg width="120" height="120" viewBox="0 0 120 120" className="shrink-0">
                  {(()=>{const r=46,circ=2*Math.PI*r;let offset=0;return donutData.map((d,i)=>{const len=d.val/donutTotal*circ;const el=<circle key={i} cx="60" cy="60" r={r} fill="none" stroke={d.color} strokeWidth="14" strokeDasharray={`${len} ${circ}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)"/>;offset+=len;return el})})()}
                  <text x="60" y="57" textAnchor="middle" fontSize="10" fill="#999">Total</text>
                  <text x="60" y="71" textAnchor="middle" fontSize="13" fontWeight="500" fill="#333">${fmt(donutTotal)}</text>
                </svg>
                <div className="flex-1">{donutData.map(d=>(<div key={d.id} className="flex items-center gap-2 py-1 text-xs"><div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{background:d.color}}/><span className="flex-1 text-gray-500">{d.name}</span><span className="font-medium">${fmt(d.val)}</span></div>))}</div>
              </div>
            )}
            {sorted.length===0 && <p className="text-gray-400 text-center py-8 text-sm">Sin gastos este mes</p>}
            {sorted.map(c=>{
              const hasDetail=c.items.length>1;const isOpen=expanded[c.id]
              return(<div key={c.id} className="mb-1">
                <div className={`flex items-center gap-2.5 py-2 px-1 rounded-lg ${hasDetail?"cursor-pointer hover:bg-gray-50":""}`} onClick={()=>hasDetail&&toggleCat(c.id)}>
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0" style={{background:CAT_BG[c.id]||"#f5f5f5"}}>{CAT_ICONS[c.id]||"📌"}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      {hasDetail && <span className={`text-[10px] text-gray-400 transition-transform ${isOpen?"rotate-90":""}`}>▶</span>}
                      <span className="text-[13px] font-medium truncate">{c.name}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded ${c.split==="50/50"?"bg-amber-50 text-amber-600":"bg-blue-50 text-blue-600"}`}>{c.split}</span>
                    </div>
                    <div className="h-1 bg-gray-100 rounded-full mt-1 overflow-hidden"><div className="h-full rounded-full" style={{width:`${Math.max((c.total+c.usd*Number(mc.exchange_rate))/mx*100,2)}%`,background:CAT_COLORS[c.id]||"#999"}}/></div>
                  </div>
                  <div className="text-right min-w-[90px]">
                    {c.total>0&&<div className="text-[13px] font-medium">${fmt(c.total)}</div>}
                    {c.usd>0&&<div className="text-[11px] font-medium text-gray-500">U$S {fmt(c.usd)}</div>}
                  </div>
                </div>
                {hasDetail&&isOpen&&(<div className="pl-12 pb-2">{c.items.map((it,i)=>(<div key={i} className="flex justify-between text-[11px] py-0.5 text-gray-500"><span>{it.sub||it.desc}</span><span className="font-medium text-gray-700">{it.cur==="USD"?`U$S ${fmt(it.amt)}`:`$${fmt(it.amt)}`}</span></div>))}</div>)}
              </div>)
            })}
          </div>
        </>)}

        {tab==="add"&&<AddExpense categories={categories} onSave={addExpense} currentMonth={currentMonth}/>}

        {tab==="forecast"&&(
          <ForecastEditor categories={categories} targetMonth={currentMonth} forecasts={monthForecasts} avg3={avg3} expenses={expenses} months={months} exchangeRate={Number(mc.exchange_rate)} onSave={saveForecast}/>
        )}

        {tab==="aportes"&&(
          <AportesTab monthId={currentMonth} mc={mc} contributions={contributions} deductions={deductions} setContributions={setContributions} setDeductions={setDeductions} ensureMonth={ensureMonth} getMonthPool={getMonthPool}/>
        )}

        {tab==="history"&&(
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-medium mb-3">{monthExp.length} gastos — ${fmt(totUYU)}{totUSD>0?` + U$S ${fmt(totUSD)}`:""}</h3>
            {monthExp.length===0&&<p className="text-gray-400 text-center py-8 text-sm">Sin gastos este mes</p>}
            {[...monthExp].sort((a,b)=>Number(b.amount)-Number(a.amount)).map(e=>{const c=categories.find(cat=>cat.id===e.category_id);return(
              <div key={e.id} className="flex items-center gap-2.5 py-2 border-b border-gray-50 last:border-0">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0" style={{background:CAT_BG[e.category_id]||"#f5f5f5"}}>{CAT_ICONS[e.category_id]||"📌"}</div>
                <div className="flex-1 min-w-0"><div className="text-xs font-medium truncate">{c?.name}{e.subcategory?` › ${e.subcategory}`:""}</div><div className="text-[10px] text-gray-400 truncate">{e.description}{e.payment_method?` · ${e.payment_method}`:""}</div></div>
                <div className="text-right"><div className="text-xs font-semibold">{e.currency==="USD"?`U$S ${fmt(Number(e.amount))}`:`$${fmt(Number(e.amount))}`}</div>{e.currency==="USD"&&<div className="text-[10px] text-gray-400">≈ ${fmt(Number(e.amount)*Number(mc.exchange_rate))}</div>}</div>
                <button onClick={()=>setEditingExpense(e)} className="text-blue-400 hover:text-blue-600 text-xs px-1 cursor-pointer" title="Editar">✎</button>
                <button onClick={()=>{if(confirm("¿Eliminar este gasto?"))deleteExpense(e.id)}} className="text-red-400 hover:text-red-600 text-xs px-1 cursor-pointer" title="Eliminar">✕</button>
              </div>
            )})}
          </div>
        )}

        {/* Edit expense modal */}
        {editingExpense&&<EditExpenseModal expense={editingExpense} categories={categories} onSave={async(updates)=>{await updateExpense(editingExpense.id,updates);setEditingExpense(null)}} onClose={()=>setEditingExpense(null)}/>}
      </div>
    </div>
  )
}

// EDIT EXPENSE MODAL
function EditExpenseModal({expense,categories,onSave,onClose}:{expense:Expense;categories:Category[];onSave:(u:Partial<{category_id:string;subcategory:string;description:string;currency:string;amount:number;payment_method:string}>)=>void;onClose:()=>void}){
  const [catId,setCatId]=useState(expense.category_id)
  const [sub,setSub]=useState(expense.subcategory||"")
  const [desc,setDesc]=useState(expense.description||"")
  const [currency,setCurrency]=useState(expense.currency)
  const [amount,setAmount]=useState(String(expense.amount))
  const [payment,setPayment]=useState(expense.payment_method||"")
  const subs=SUBS[catId]||[]

  return(
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl p-4 w-full max-w-md max-h-[90vh] overflow-y-auto" onClick={e=>e.stopPropagation()}>
        <div className="flex justify-between items-center mb-3"><h3 className="text-sm font-medium">Editar gasto</h3><button onClick={onClose} className="text-gray-400 hover:text-gray-600 cursor-pointer">✕</button></div>
        <div className="mb-3">
          <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Monto</label>
          <div className="flex items-center gap-2">
            <input type="number" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} className="text-xl font-semibold w-full outline-none border border-gray-200 rounded-lg p-2"/>
            <div className="flex rounded-lg overflow-hidden border border-gray-200 shrink-0">
              <button onClick={()=>setCurrency("UYU")} className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${currency==="UYU"?"bg-[#1a2332] text-white":"text-gray-500"}`}>UYU</button>
              <button onClick={()=>setCurrency("USD")} className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${currency==="USD"?"bg-[#1a2332] text-white":"text-gray-500"}`}>USD</button>
            </div>
          </div>
        </div>
        <div className="mb-3">
          <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Categoría</label>
          <select value={catId} onChange={e=>{setCatId(e.target.value);setSub("")}} className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white">
            {categories.map(c=><option key={c.id} value={c.id}>{CAT_ICONS[c.id]} {c.name}</option>)}
          </select>
        </div>
        {subs.length>0&&(
          <div className="mb-3">
            <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Subcategoría</label>
            <div className="flex flex-wrap gap-1">{subs.map(s=>(<button key={s} onClick={()=>setSub(s)} className={`px-2 py-1 text-xs rounded-md border cursor-pointer ${sub===s?"bg-[#1a2332] text-white border-[#1a2332]":"border-gray-200 text-gray-500"}`}>{s}</button>))}</div>
          </div>
        )}
        <div className="mb-3"><label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Descripción</label><input value={desc} onChange={e=>setDesc(e.target.value)} className="w-full p-2 border border-gray-200 rounded-lg text-sm"/></div>
        <div className="mb-4"><label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Medio de pago</label><select value={payment} onChange={e=>setPayment(e.target.value)} className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white"><option value="">—</option>{PAYMENTS.map(p=><option key={p} value={p}>{p}</option>)}</select></div>
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-500 cursor-pointer hover:bg-gray-50">Cancelar</button>
          <button onClick={()=>onSave({category_id:catId,subcategory:sub,description:desc,currency,amount:Number(amount),payment_method:payment})} className="flex-1 py-2 bg-[#1a2332] text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-[#2a3a4f]">Guardar</button>
        </div>
      </div>
    </div>
  )
}

// ADD EXPENSE WITH INSTALLMENTS
function AddExpense({categories,onSave,currentMonth}:{categories:Category[];onSave:(c:string,s:string,d:string,cu:string,a:number,p:string,inst:number,startInst:number)=>Promise<boolean>;currentMonth:string}){
  const [catId,setCatId]=useState("")
  const [sub,setSub]=useState("")
  const [desc,setDesc]=useState("")
  const [currency,setCurrency]=useState("UYU")
  const [amount,setAmount]=useState("")
  const [payment,setPayment]=useState("")
  const [saved,setSaved]=useState(false)
  const [saving,setSaving]=useState(false)
  const [isCuota,setIsCuota]=useState(false)
  const [numCuotas,setNumCuotas]=useState(3)
  const [cuotaActual,setCuotaActual]=useState(1)
  const subs=SUBS[catId]||[]

  const cuotaAmt = isCuota && Number(amount) > 0 && numCuotas > 0 ? Math.round(Number(amount) / numCuotas * 100) / 100 : 0
  const cuotasRestantes = numCuotas - cuotaActual + 1

  const save=async()=>{
    if(!catId||!amount)return
    setSaving(true)
    const ok=await onSave(catId,sub,desc||sub,currency,Number(amount),payment,isCuota?numCuotas:1,isCuota?cuotaActual:1)
    setSaving(false)
    if(ok){setAmount("");setDesc("");setSub("");setCatId("");setPayment("");setIsCuota(false);setNumCuotas(3);setCuotaActual(1);setSaved(true);setTimeout(()=>setSaved(false),2000)}
  }

  // Generate installment preview months
  const previewMonths = useMemo(()=>{
    if(!isCuota||numCuotas<2) return []
    const [y,m]=currentMonth.split("-").map(Number)
    const months=[]
    for(let i=cuotaActual-1;i<numCuotas;i++){
      let em=m+1+(i-(cuotaActual-1)),ey=y
      while(em>12){em-=12;ey++}
      months.push({mk:mkKey(ey,em),label:`${MN[em]} ${ey}`,num:i+1,isCurrent:i===cuotaActual-1})
    }
    return months
  },[isCuota,numCuotas,cuotaActual,currentMonth])

  const renderSubs=()=>{
    if(subs.length===0)return null
    const groups = catId==="c06"?COLE_GROUPS:catId==="c20"?NAFTA_GROUPS:null
    if(groups){
      return(<div className="bg-white rounded-xl border border-gray-200 p-4 mb-3">
        <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-2">Subcategoría</label>
        {Object.entries(groups).map(([grp,items])=>(<div key={grp} className="mb-2"><div className="text-xs font-semibold text-gray-500 mb-1">{grp}</div><div className="flex flex-wrap gap-1">{items.map(s=>{const v=`${grp} ${s}`;return<button key={v} onClick={()=>setSub(v)} className={`px-2 py-1 text-xs rounded-md border cursor-pointer transition-all ${sub===v?"bg-[#1a2332] text-white border-[#1a2332]":"border-gray-200 text-gray-500 hover:border-gray-400"}`}>{s}</button>})}</div></div>))}
      </div>)
    }
    return(<div className="bg-white rounded-xl border border-gray-200 p-4 mb-3">
      <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-2">Subcategoría</label>
      <div className="flex flex-wrap gap-1">{subs.map(s=>(<button key={s} onClick={()=>setSub(s)} className={`px-2 py-1 text-xs rounded-md border cursor-pointer transition-all ${sub===s?"bg-[#1a2332] text-white border-[#1a2332]":"border-gray-200 text-gray-500 hover:border-gray-400"}`}>{s}</button>))}</div>
    </div>)
  }

  return(
    <div>
      {saved&&<div className="bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-2 rounded-lg text-center font-medium mb-3">Gasto guardado ✓</div>}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-3">
        <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Monto {isCuota?"total":""}</label>
        <div className="flex items-center gap-2">
          <span className="text-2xl text-gray-300">$</span>
          <input type="number" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0" className="text-3xl font-semibold w-full outline-none bg-transparent"/>
          <div className="flex rounded-lg overflow-hidden border border-gray-200">
            <button onClick={()=>setCurrency("UYU")} className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${currency==="UYU"?"bg-[#1a2332] text-white":"text-gray-500"}`}>UYU</button>
            <button onClick={()=>setCurrency("USD")} className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${currency==="USD"?"bg-[#1a2332] text-white":"text-gray-500"}`}>USD</button>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-3">
        <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-2">Categoría</label>
        <select value={catId} onChange={e=>{setCatId(e.target.value);setSub("")}} className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white">
          <option value="">Seleccionar...</option>
          {categories.map(c=><option key={c.id} value={c.id}>{CAT_ICONS[c.id]} {c.name}</option>)}
        </select>
      </div>
      {renderSubs()}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-3">
        <div className="mb-3"><label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Descripción</label><input value={desc} onChange={e=>setDesc(e.target.value)} placeholder="Opcional" className="w-full p-2 border border-gray-200 rounded-lg text-sm"/></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Medio de pago</label><select value={payment} onChange={e=>setPayment(e.target.value)} className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white"><option value="">Seleccionar...</option>{PAYMENTS.map(p=><option key={p} value={p}>{p}</option>)}</select></div>
          <div><label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Fecha</label><input type="date" className="w-full p-2 border border-gray-200 rounded-lg text-sm"/></div>
        </div>
      </div>

      {/* CUOTAS */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-3">
        <div className="flex items-center gap-3 cursor-pointer" onClick={()=>setIsCuota(!isCuota)}>
          <div className={`w-10 h-5.5 rounded-full relative transition-colors ${isCuota?"bg-green-500":"bg-gray-300"}`} style={{width:40,height:22}}>
            <div className="absolute top-0.5 w-4.5 h-4.5 bg-white rounded-full transition-all shadow-sm" style={{width:18,height:18,top:2,left:isCuota?20:2}}/>
          </div>
          <span className="text-sm">Pago en cuotas</span>
        </div>

        {isCuota&&(
          <div className="bg-gray-50 rounded-lg p-3 mt-3">
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Cantidad de cuotas</label>
                <input type="number" min="2" max="48" value={numCuotas} onChange={e=>setNumCuotas(Math.max(2,Number(e.target.value)))} className="w-full p-2 border border-gray-200 rounded-lg text-sm text-center bg-white"/>
              </div>
              <div>
                <label className="text-[10px] text-gray-400 uppercase tracking-wider block mb-1">Cuota actual</label>
                <div className="flex items-center gap-1">
                  <input type="number" min="1" max={numCuotas} value={cuotaActual} onChange={e=>setCuotaActual(Math.max(1,Math.min(numCuotas,Number(e.target.value))))} className="w-full p-2 border border-gray-200 rounded-lg text-sm text-center bg-white"/>
                  <span className="text-xs text-gray-400 whitespace-nowrap">de {numCuotas}</span>
                </div>
              </div>
            </div>
            {cuotaAmt>0&&(
              <div className="text-sm mb-3">Monto por cuota: <span className="font-semibold">${fmt(cuotaAmt)}</span></div>
            )}
            {previewMonths.length>0&&(
              <div className="border-t border-gray-200 pt-3">
                <div className="text-[10px] text-gray-400 uppercase tracking-wider mb-2">Vista previa de cuotas</div>
                {previewMonths.map(pm=>(
                  <div key={pm.mk} className="flex justify-between items-center text-xs py-1 border-b border-gray-100 last:border-0">
                    <span className="text-gray-500">{pm.isCurrent?<span className="bg-gray-200 rounded px-1.5 py-0.5">{pm.label}</span>:pm.label}<span className="text-[10px] text-gray-400 ml-1">{pm.num}/{numCuotas}</span></span>
                    <span className="font-medium">${fmt(cuotaAmt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <button onClick={save} disabled={!catId||!amount||saving} className="w-full py-3 bg-[#1a2332] text-white rounded-xl font-semibold text-sm hover:bg-[#2a3a4f] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer">
        {saving?"Guardando...":`Guardar gasto${isCuota?` (${cuotasRestantes} cuotas)`:""}`}
      </button>
    </div>
  )
}

// FORECAST EDITOR - Bimonetaria with subcategories + aportes
function ForecastEditor({categories,targetMonth,forecasts,avg3,expenses,months,exchangeRate,onSave}:{categories:Category[];targetMonth:string;forecasts:Forecast[];avg3:Record<string,number>;expenses:Expense[];months:MonthConfig[];exchangeRate:number;onSave:(catId:string,sub:string,amtUYU:number,amtUSD:number,month:string)=>void}){
  const [editing,setEditing]=useState<Record<string,string>>({})
  const [fcExpanded,setFcExpanded]=useState<Record<string,boolean>>({})
  const [tgtY,tgtM]=targetMonth.split("-").map(Number)
  const tc=exchangeRate||40.55

  // Real expenses by cat+sub+currency
  const realData: Record<string,Record<string,{uyu:number;usd:number}>>={}
  expenses.filter(e=>e.month_id===targetMonth).forEach(e=>{
    if(!realData[e.category_id]) realData[e.category_id]={}
    const sk=e.subcategory||""
    if(!realData[e.category_id][sk]) realData[e.category_id][sk]={uyu:0,usd:0}
    if(e.currency==="UYU") realData[e.category_id][sk].uyu+=Number(e.amount)
    else realData[e.category_id][sk].usd+=Number(e.amount)
  })
  const catReal=(cId:string)=>{
    const subs=realData[cId]||{}
    let u=0,d=0;Object.values(subs).forEach(v=>{u+=v.uyu;d+=v.usd});return{uyu:u,usd:d}
  }

  // Avg3 by cat+currency
  const avg3U: Record<string,number>={...avg3}
  const avg3D: Record<string,number>={}
  for(let i=0;i<3;i++){
    let pm=tgtM-1-i,py=tgtY;while(pm<1){pm+=12;py--}
    expenses.filter(e=>e.month_id===mkKey(py,pm)&&e.currency==="USD").forEach(e=>{
      avg3D[e.category_id]=(avg3D[e.category_id]||0)+Number(e.amount)
    })
  }
  Object.keys(avg3D).forEach(k=>{avg3D[k]=Math.round(avg3D[k]/3*100)/100})

  // Last expense per cat
  const lastExp: Record<string,{month:string;uyu:number;usd:number}>={}
  const allMks=months.map(m=>m.id).sort().reverse()
  categories.forEach(c=>{
    for(const mk of allMks){
      if(mk>=targetMonth) continue
      const uyu=expenses.filter(e=>e.month_id===mk&&e.category_id===c.id&&e.currency==="UYU").reduce((s,e)=>s+Number(e.amount),0)
      const usd=expenses.filter(e=>e.month_id===mk&&e.category_id===c.id&&e.currency==="USD").reduce((s,e)=>s+Number(e.amount),0)
      if(uyu>0||usd>0){lastExp[c.id]={month:mk,uyu,usd};break}
    }
  })

  const hasUSD=(cId:string)=>{
    const r=catReal(cId);return r.usd>0||(avg3D[cId]||0)>0||(lastExp[cId]?.usd||0)>0
  }

  // Forecast totals per category (sum of subcategory forecasts)
  const catFc=(cId:string)=>{
    const cfs=forecasts.filter(f=>f.category_id===cId)
    let u=0,d=0;cfs.forEach(f=>{u+=Number(f.estimated_amount);d+=Number(f.estimated_usd||0)});return{uyu:u,usd:d}
  }

  const handleBlur=(key:string)=>{
    // key: "catId" or "catId::subName" or "catId_usd" or "catId::subName_usd"
    const isUSD=key.endsWith("_usd")
    const clean=isUSD?key.slice(0,-4):key
    const parts=clean.split("::")
    const catId=parts[0]
    const subName=parts[1]||""
    const fc=forecasts.find(f=>f.category_id===catId&&f.subcategory===subName)
    const curU=fc?Number(fc.estimated_amount):0
    const curD=fc?Number(fc.estimated_usd||0):0
    const val=Number(editing[key]||0)
    if(isUSD) onSave(catId,subName,curU,val,targetMonth)
    else onSave(catId,subName,val,curD,targetMonth)
    setEditing(p=>{const n={...p};delete n[key];return n})
  }

  const InputCell=({editKey,currentVal,placeholder,small}:{editKey:string;currentVal:number;placeholder?:string;small?:boolean})=>{
    const isEd=editing[editKey]!==undefined
    return <input type="number" step={small?"0.01":"1"} className={`w-full text-right p-1 border border-gray-200 rounded ${small?"text-[10px]":"text-[11px]"} bg-gray-50 focus:bg-white focus:border-blue-300 outline-none`}
      value={isEd?editing[editKey]:(currentVal>0?currentVal:"")}
      onChange={e=>setEditing(p=>({...p,[editKey]:e.target.value}))}
      onBlur={()=>handleBlur(editKey)}
      onKeyDown={e=>e.key==="Enter"&&(e.target as HTMLInputElement).blur()}
      placeholder={placeholder||"0"}/>
  }

  // Aportes calculation from forecasts
  const catMap=Object.fromEntries(categories.map(c=>[c.id,c]))
  let fcT50=0,fcT60=0,fcUSD50=0,fcUSD60=0,segurosUSD=0
  categories.forEach(c=>{
    const f=catFc(c.id)
    if(c.split==="50/50"){fcT50+=f.uyu;fcUSD50+=f.usd}else{fcT60+=f.uyu;fcUSD60+=f.usd}
    if(c.id==="c20") segurosUSD+=f.usd
  })
  if(segurosUSD===0){const nr=catReal("c20");segurosUSD=nr.usd}
  const g50=fcT50*.5,g60=fcT60*.6,gSub=g50+g60
  const n50=fcT50*.5,n60=fcT60*.4,nSub=n50+n60
  const segDesc=segurosUSD*tc
  const gDep=gSub-segDesc
  const nUSD=(fcUSD50*.5+fcUSD60*.4)
  const hasFcData=forecasts.length>0

  let tAvgU=0,tAvgD=0,tFcU=0,tFcD=0,tLastU=0,tLastD=0,tRealU=0,tRealD=0

  return(
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <h3 className="text-sm font-medium mb-1">Previsión — {MN[tgtM]} {tgtY}</h3>
      <p className="text-[11px] text-gray-400 mb-3">Completá el estimado. Las categorías con ▶ se expanden para editar subcategorías.</p>

      {hasFcData&&(
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-blue-50 rounded-xl p-3">
            <div className="text-xs font-medium text-blue-700 mb-2">Gordo debe aportar</div>
            <div className="flex justify-between text-[11px] text-blue-500"><span>50/50</span><span className="font-medium">${fmt(g50)}</span></div>
            <div className="flex justify-between text-[11px] text-blue-500"><span>60/40</span><span className="font-medium">${fmt(g60)}</span></div>
            <div className="flex justify-between text-[11px] text-blue-600 font-medium border-t border-blue-100 mt-1 pt-1"><span>Subtotal UYU</span><span>${fmt(gSub)}</span></div>
            {segurosUSD>0&&(<>
              <div className="flex justify-between text-[10px] text-blue-400 mt-1"><span>Seguros auto (USD)</span><span>U$S {fmt(segurosUSD)}</span></div>
              <div className="flex justify-between text-[10px] text-blue-500"><span>Equiv. $U (× TC {fmt(tc)})</span><span>−${fmt(segDesc)}</span></div>
            </>)}
            <div className="flex justify-between text-sm font-medium text-blue-900 border-t-2 border-blue-200 mt-1 pt-1"><span className="text-[11px] font-normal">Depósito BBVA</span><span>${fmt(gDep)}</span></div>
          </div>
          <div className="bg-pink-50 rounded-xl p-3">
            <div className="text-xs font-medium text-pink-700 mb-2">Nat debe aportar</div>
            <div className="flex justify-between text-[11px] text-pink-500"><span>50/50</span><span className="font-medium">${fmt(n50)}</span></div>
            <div className="flex justify-between text-[11px] text-pink-500"><span>60/40</span><span className="font-medium">${fmt(n60)}</span></div>
            <div className="flex justify-between text-sm font-medium text-pink-900 border-t border-pink-100 mt-1 pt-1"><span className="text-[11px] font-normal">Aporte UYU</span><span>${fmt(nSub)}</span></div>
            {nUSD>0&&<div className="text-[10px] text-pink-500 mt-1">+ U$S {fmt(nUSD)} aparte</div>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-7 gap-1 text-[8px] font-medium text-gray-400 uppercase mb-1 px-1">
        <div className="col-span-2">Categoría</div><div className="text-right">Prom. 3m</div><div className="text-right">Últ. gasto</div><div className="text-right">Previsión</div><div className="text-right">Real</div><div className="text-right">Delta</div>
      </div>

      {categories.map(c=>{
        const avU=avg3U[c.id]||0;tAvgU+=avU
        const avD=avg3D[c.id]||0;tAvgD+=avD
        const fc=catFc(c.id);tFcU+=fc.uyu;tFcD+=fc.usd
        const real=catReal(c.id);tRealU+=real.uyu;tRealD+=real.usd
        const last=lastExp[c.id];if(last){tLastU+=last.uyu;tLastD+=last.usd}
        const deltaU=fc.uyu-real.uyu
        const deltaD=fc.usd-real.usd
        const lastMk=last?last.month.split("-").map(Number):null
        const lbl=lastMk?MN[lastMk[1]].substring(0,3):""
        const showUSD=hasUSD(c.id)
        const subs=SUBS[c.id]||[]
        const hasSubs=subs.length>0
        const isOpen=fcExpanded[c.id]

        // For categories WITHOUT subs: single editable row (forecast stored with subcategory="")
        // For categories WITH subs: total row (read-only sum) + expandable sub rows
        const fcForCat=forecasts.find(f=>f.category_id===c.id&&f.subcategory==="")

        return(
          <div key={c.id} className="border-b border-gray-50">
            {/* Main UYU row */}
            <div className={`grid grid-cols-7 gap-1 items-center text-[11px] py-1.5 px-1 ${hasSubs?"cursor-pointer hover:bg-gray-50":""}`}
              onClick={()=>hasSubs&&setFcExpanded(p=>({...p,[c.id]:!p[c.id]}))}>
              <div className="flex items-center gap-1 truncate col-span-2">
                {hasSubs?<span className={`text-[9px] text-gray-400 transition-transform ${isOpen?"rotate-90":""}`}>▶</span>:<span className="w-[10px]"/>}
                <span className="text-xs">{CAT_ICONS[c.id]}</span>
                <span className="font-medium text-gray-600 truncate text-[10px]">{c.name}</span>
                {showUSD&&<span className="text-[7px] text-blue-500 bg-blue-50 px-1 rounded">$U</span>}
              </div>
              <div className="text-right text-gray-400">{avU>0?`$${fmt(avU)}`:"—"}</div>
              <div className="text-right text-gray-400">{last&&last.uyu>0?<span>${fmt(last.uyu)} <span className="text-[7px]">({lbl})</span></span>:"—"}</div>
              {hasSubs?(
                <div className="text-right font-medium text-gray-600">{fc.uyu>0?`$${fmt(fc.uyu)}`:"—"}</div>
              ):(
                <div className="text-right"><InputCell editKey={c.id} currentVal={fcForCat?Number(fcForCat.estimated_amount):0}/></div>
              )}
              <div className={`text-right ${real.uyu>0?"text-amber-600 font-medium":"text-gray-400"}`}>{real.uyu>0?`$${fmt(real.uyu)}`:"—"}</div>
              <div className={`text-right font-medium ${fc.uyu===0||real.uyu===0?"text-gray-300":deltaU>=0?"text-green-600":"text-red-500"}`}>{fc.uyu>0&&real.uyu>0?`${deltaU>=0?"+":""}$${fmt(deltaU)}`:"—"}</div>
            </div>

            {/* USD row for main category */}
            {showUSD&&!hasSubs&&(
              <div className="grid grid-cols-7 gap-1 items-center text-[10px] py-1 px-1 bg-amber-50/30">
                <div className="col-span-2 pl-6"><span className="text-[7px] text-amber-600 bg-amber-50 px-1 rounded">USD</span></div>
                <div className="text-right text-gray-400">{avD>0?`U$S ${fmt(avD)}`:"—"}</div>
                <div className="text-right text-gray-400">{last&&last.usd>0?`U$S ${fmt(last.usd)}`:"—"}</div>
                <div className="text-right"><InputCell editKey={c.id+"_usd"} currentVal={fcForCat?Number(fcForCat.estimated_usd||0):0} small/></div>
                <div className={`text-right ${real.usd>0?"text-amber-600 font-medium":"text-gray-400"}`}>{real.usd>0?`U$S ${fmt(real.usd)}`:"—"}</div>
                <div className={`text-right font-medium ${fc.usd===0||real.usd===0?"text-gray-300":deltaD>=0?"text-green-600":"text-red-500"}`}>{fc.usd>0&&real.usd>0?`${deltaD>=0?"+":""}U$S ${fmt(deltaD)}`:"—"}</div>
              </div>
            )}

            {/* Expanded subcategories */}
            {hasSubs&&isOpen&&(
              <div className="bg-gray-50/50 py-1">
                {subs.map(sub=>{
                  const subFc=forecasts.find(f=>f.category_id===c.id&&f.subcategory===sub)
                  const subFcU=subFc?Number(subFc.estimated_amount):0
                  const subFcD=subFc?Number(subFc.estimated_usd||0):0
                  const subReal=realData[c.id]?.[sub]||{uyu:0,usd:0}
                  const subKey=`${c.id}::${sub}`
                  // Check if this sub has USD historically
                  const subHasUSD=(subReal.usd>0)||(sub.includes("SEGUROS"))
                  return(
                    <div key={sub}>
                      <div className="grid grid-cols-7 gap-1 items-center text-[10px] py-1 px-1">
                        <div className="col-span-2 pl-8 text-gray-500 truncate">{sub}</div>
                        <div></div><div></div>
                        <div className="text-right"><InputCell editKey={subKey} currentVal={subFcU} small/></div>
                        <div className={`text-right ${subReal.uyu>0?"text-amber-600 font-medium":"text-gray-400"}`}>{subReal.uyu>0?`$${fmt(subReal.uyu)}`:"—"}</div>
                        <div className={`text-right font-medium ${subFcU===0||subReal.uyu===0?"text-gray-300":subFcU-subReal.uyu>=0?"text-green-600":"text-red-500"}`}>{subFcU>0&&subReal.uyu>0?`${subFcU-subReal.uyu>=0?"+":""}$${fmt(subFcU-subReal.uyu)}`:"—"}</div>
                      </div>
                      {subHasUSD&&(
                        <div className="grid grid-cols-7 gap-1 items-center text-[9px] py-0.5 px-1">
                          <div className="col-span-2 pl-10 text-gray-400"><span className="text-[7px] text-amber-600 bg-amber-50 px-1 rounded">USD</span></div>
                          <div></div><div></div>
                          <div className="text-right"><InputCell editKey={subKey+"_usd"} currentVal={subFcD} small/></div>
                          <div className={`text-right ${subReal.usd>0?"text-amber-500 font-medium":"text-gray-400"}`}>{subReal.usd>0?`U$S ${fmt(subReal.usd)}`:"—"}</div>
                          <div className="text-right text-gray-300">—</div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* USD total row for categories with subs */}
            {showUSD&&hasSubs&&(
              <div className="grid grid-cols-7 gap-1 items-center text-[10px] py-1 px-1 bg-amber-50/30">
                <div className="col-span-2 pl-4"><span className="text-[7px] text-amber-600 bg-amber-50 px-1 rounded">USD total</span></div>
                <div className="text-right text-gray-400">{avD>0?`U$S ${fmt(avD)}`:"—"}</div>
                <div className="text-right text-gray-400">{last&&last.usd>0?`U$S ${fmt(last.usd)}`:"—"}</div>
                <div className="text-right font-medium text-gray-600">{fc.usd>0?`U$S ${fmt(fc.usd)}`:"—"}</div>
                <div className={`text-right ${real.usd>0?"text-amber-600 font-medium":"text-gray-400"}`}>{real.usd>0?`U$S ${fmt(real.usd)}`:"—"}</div>
                <div className={`text-right font-medium ${fc.usd===0||real.usd===0?"text-gray-300":deltaD>=0?"text-green-600":"text-red-500"}`}>{fc.usd>0&&real.usd>0?`${deltaD>=0?"+":""}U$S ${fmt(deltaD)}`:"—"}</div>
              </div>
            )}
          </div>
        )
      })}

      <div className="grid grid-cols-7 gap-1 text-[11px] font-semibold py-2 px-1 border-t-2 border-gray-800 mt-2">
        <div className="col-span-2">TOTAL $U</div><div className="text-right">${fmt(tAvgU)}</div><div className="text-right">${fmt(tLastU)}</div><div className="text-right">${fmt(tFcU)}</div><div className="text-right">${fmt(tRealU)}</div>
        <div className={`text-right ${tFcU===0||tRealU===0?"text-gray-300":tFcU-tRealU>=0?"text-green-600":"text-red-500"}`}>{tFcU>0&&tRealU>0?`${tFcU-tRealU>=0?"+":""}$${fmt(tFcU-tRealU)}`:"—"}</div>
      </div>
      {(tRealD>0||tFcD>0||tAvgD>0)&&(
        <div className="grid grid-cols-7 gap-1 text-[10px] font-semibold py-1 px-1 text-gray-500">
          <div className="col-span-2">TOTAL USD</div><div className="text-right">U$S {fmt(tAvgD)}</div><div className="text-right">U$S {fmt(tLastD)}</div><div className="text-right">U$S {fmt(tFcD)}</div><div className="text-right text-amber-500">U$S {fmt(tRealD)}</div>
          <div className={`text-right ${tFcD===0||tRealD===0?"text-gray-300":tFcD-tRealD>=0?"text-green-600":"text-red-500"}`}>{tFcD>0&&tRealD>0?`${tFcD-tRealD>=0?"+":""}U$S ${fmt(tFcD-tRealD)}`:"—"}</div>
        </div>
      )}
    </div>
  )
}

// APORTES TAB
function AportesTab({monthId,mc,contributions,deductions,setContributions,setDeductions,ensureMonth,getMonthPool}:{monthId:string;mc:MonthConfig;contributions:Contribution[];deductions:Deduction[];setContributions:React.Dispatch<React.SetStateAction<Contribution[]>>;setDeductions:React.Dispatch<React.SetStateAction<Deduction[]>>;ensureMonth:(mk:string)=>Promise<void>;getMonthPool:(mk:string)=>number}){
  const [saving,setSaving]=useState(false)
  const [newDedDesc,setNewDedDesc]=useState<Record<string,string>>({})
  const [newDedAmt,setNewDedAmt]=useState<Record<string,string>>({})

  const gordoC=contributions.find(c=>c.month_id===monthId&&c.person==="gordo")
  const natC=contributions.find(c=>c.month_id===monthId&&c.person==="nat")
  const gordoDeds=deductions.filter(d=>d.month_id===monthId&&d.person==="gordo")
  const natDeds=deductions.filter(d=>d.month_id===monthId&&d.person==="nat")

  const [gordoUSD,setGordoUSD]=useState(gordoC?String(gordoC.usd_amount):"")
  const [gordoTC,setGordoTC]=useState(gordoC?String(gordoC.exchange_rate):String(mc.exchange_rate))
  const [gordoPesos,setGordoPesos]=useState(gordoC?String(gordoC.pesos_amount):"")
  const [natUSD,setNatUSD]=useState(natC?String(natC.usd_amount):"")
  const [natTC,setNatTC]=useState(natC?String(natC.exchange_rate):String(mc.exchange_rate))
  const [natPesos,setNatPesos]=useState(natC?String(natC.pesos_amount):"")

  useEffect(()=>{
    setGordoUSD(gordoC?String(gordoC.usd_amount):"")
    setGordoTC(gordoC?String(gordoC.exchange_rate):String(mc.exchange_rate))
    setGordoPesos(gordoC?String(gordoC.pesos_amount):"")
    setNatUSD(natC?String(natC.usd_amount):"")
    setNatTC(natC?String(natC.exchange_rate):String(mc.exchange_rate))
    setNatPesos(natC?String(natC.pesos_amount):"")
  },[monthId])

  const gUSD=Number(gordoUSD)||0, gTC=Number(gordoTC)||0, gPesos=Number(gordoPesos)||0
  const nUSD=Number(natUSD)||0, nTC=Number(natTC)||0, nPesos=Number(natPesos)||0
  const gordoBruto=gUSD*gTC+gPesos
  const natBruto=nUSD*nTC+nPesos
  const poolTotal=gordoBruto+natBruto
  const gordoDedsTotal=gordoDeds.reduce((s,d)=>s+Number(d.amount),0)
  const natDedsTotal=natDeds.reduce((s,d)=>s+Number(d.amount),0)
  const gordoGiro=gordoBruto-gordoDedsTotal
  const natGiro=natBruto-natDedsTotal

  const saveContrib=async(person:string)=>{
    setSaving(true)
    await ensureMonth(monthId)
    const isGordo=person==="gordo"
    const data={month_id:monthId,person,usd_amount:isGordo?gUSD:nUSD,exchange_rate:isGordo?gTC:nTC,pesos_amount:isGordo?gPesos:nPesos}
    const existing=contributions.find(c=>c.month_id===monthId&&c.person===person)
    if(existing){
      const {data:r}=await supabase.from("contributions").update(data).eq("id",existing.id).select().single()
      if(r) setContributions(prev=>prev.map(c=>c.id===existing.id?r:c))
    }else{
      const {data:r}=await supabase.from("contributions").insert(data).select().single()
      if(r) setContributions(prev=>[...prev,r])
    }
    // Update month pool_total
    const newPool=person==="gordo"?(gUSD*gTC+gPesos)+natBruto:gordoBruto+(nUSD*nTC+nPesos)
    await supabase.from("months").update({pool_total:newPool,exchange_rate:isGordo?gTC:nTC}).eq("id",monthId)
    setSaving(false)
  }

  const addDeduction=async(person:string)=>{
    const desc=newDedDesc[person]||"";const amt=Number(newDedAmt[person]||0)
    if(!desc||!amt) return
    await ensureMonth(monthId)
    const {data}=await supabase.from("deductions").insert({month_id:monthId,person,description:desc,amount:amt}).select().single()
    if(data) setDeductions(prev=>[...prev,data])
    setNewDedDesc(p=>({...p,[person]:""}));setNewDedAmt(p=>({...p,[person]:""}))
  }

  const removeDeduction=async(id:string)=>{
    await supabase.from("deductions").delete().eq("id",id)
    setDeductions(prev=>prev.filter(d=>d.id!==id))
  }

  const PersonBox=({person,label,color,usd,setUsd,tc,setTc,pesos,setPesos,bruto}:{person:string;label:string;color:"blue"|"pink";usd:string;setUsd:(v:string)=>void;tc:string;setTc:(v:string)=>void;pesos:string;setPesos:(v:string)=>void;bruto:number})=>{
    const bg=color==="blue"?"bg-blue-50":"bg-pink-50"
    const txt=color==="blue"?"text-blue-":"text-pink-"
    return(
      <div className={`${bg} rounded-xl p-3`}>
        <div className={`text-sm font-medium ${txt}700 mb-3`}>{label}</div>
        <div className="mb-2"><label className={`text-[9px] ${txt}500 uppercase tracking-wider block mb-1`}>USD cambiados</label><input type="number" step="0.01" value={usd} onChange={e=>setUsd(e.target.value)} onBlur={()=>saveContrib(person)} className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white" placeholder="0"/></div>
        <div className="mb-2"><label className={`text-[9px] ${txt}500 uppercase tracking-wider block mb-1`}>Tipo de cambio</label><input type="number" step="0.01" value={tc} onChange={e=>setTc(e.target.value)} onBlur={()=>saveContrib(person)} className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white"/></div>
        <div className="mb-2"><label className={`text-[9px] ${txt}500 uppercase tracking-wider block mb-1`}>Aporte adicional en $U</label><input type="number" step="0.01" value={pesos} onChange={e=>setPesos(e.target.value)} onBlur={()=>saveContrib(person)} className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white" placeholder="0"/></div>
        <div className={`text-[11px] ${txt}600 border-t border-${color}-100 pt-2 mt-1`}>
          <div className="flex justify-between py-0.5"><span>USD × TC</span><span className="font-medium">${fmt((Number(usd)||0)*(Number(tc)||0))}</span></div>
          <div className="flex justify-between py-0.5"><span>+ Pesos</span><span className="font-medium">${fmt(Number(pesos)||0)}</span></div>
          <div className={`flex justify-between text-sm font-medium ${txt}900 border-t border-${color}-200 mt-1 pt-1`}><span className="text-[11px] font-normal">Aporte</span><span>${fmt(bruto)}</span></div>
        </div>
      </div>
    )
  }

  const DedsBox=({person,label,color,deds,dedsTotal,bruto}:{person:string;label:string;color:"blue"|"pink";deds:Deduction[];dedsTotal:number;bruto:number})=>{
    const bg=color==="blue"?"bg-blue-50":"bg-pink-50"
    const txt=color==="blue"?"text-blue-":"text-pink-"
    return(
      <div className={`${bg} rounded-xl p-3`}>
        <div className={`text-xs font-medium ${txt}700 mb-2`}>Descuentos {label} (no pasan por BBVA)</div>
        {deds.map(d=>(
          <div key={d.id} className="flex items-center gap-2 mb-1.5">
            <span className="flex-1 text-xs text-gray-600 truncate">{d.description}</span>
            <span className="text-xs font-medium min-w-[70px] text-right">${fmt(Number(d.amount))}</span>
            <button onClick={()=>removeDeduction(d.id)} className="text-red-400 hover:text-red-600 text-xs cursor-pointer">✕</button>
          </div>
        ))}
        <div className="flex items-center gap-2 mt-2">
          <input value={newDedDesc[person]||""} onChange={e=>setNewDedDesc(p=>({...p,[person]:e.target.value}))} placeholder="Descripción" className="flex-1 p-1.5 border border-gray-200 rounded text-xs bg-white"/>
          <input type="number" value={newDedAmt[person]||""} onChange={e=>setNewDedAmt(p=>({...p,[person]:e.target.value}))} placeholder="Monto" className="w-[80px] p-1.5 border border-gray-200 rounded text-xs bg-white text-right"/>
          <button onClick={()=>addDeduction(person)} className={`${txt}600 text-xs font-medium cursor-pointer`}>+</button>
        </div>
        <div className={`text-[11px] ${txt}600 border-t border-${color}-100 pt-2 mt-3`}>
          <div className="flex justify-between py-0.5"><span>Aporte bruto</span><span className="font-medium">${fmt(bruto)}</span></div>
          <div className="flex justify-between py-0.5"><span>− Descuentos ({deds.length})</span><span className="font-medium">−${fmt(dedsTotal)}</span></div>
          <div className={`flex justify-between text-sm font-medium ${txt}900 border-t border-${color}-200 mt-1 pt-1`}><span className="text-[11px] font-normal">Giro BBVA</span><span>${fmt(bruto-dedsTotal)}</span></div>
        </div>
      </div>
    )
  }

  return(
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <h3 className="text-sm font-medium mb-3">Aportes — {MN[mc.month]} {mc.year}</h3>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <PersonBox person="gordo" label="Gordo" color="blue" usd={gordoUSD} setUsd={setGordoUSD} tc={gordoTC} setTc={setGordoTC} pesos={gordoPesos} setPesos={setGordoPesos} bruto={gordoBruto}/>
        <PersonBox person="nat" label="Nat" color="pink" usd={natUSD} setUsd={setNatUSD} tc={natTC} setTc={setNatTC} pesos={natPesos} setPesos={setNatPesos} bruto={natBruto}/>
      </div>

      {/* Pool summary */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        <div className="bg-[#1a2332] rounded-xl px-3 py-3 text-center"><div className="text-[9px] text-[#6688aa] uppercase tracking-wider">Pool del mes</div><div className="text-xl font-medium text-white mt-1">${fmt(poolTotal)}</div></div>
        <div className="bg-gray-100 rounded-xl px-3 py-3 text-center"><div className="text-[9px] text-gray-400 uppercase tracking-wider">Gordo</div><div className="text-base font-medium mt-1">${fmt(gordoBruto)}</div></div>
        <div className="bg-gray-100 rounded-xl px-3 py-3 text-center"><div className="text-[9px] text-gray-400 uppercase tracking-wider">Nat</div><div className="text-base font-medium mt-1">${fmt(natBruto)}</div></div>
      </div>

      {/* Deductions */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <DedsBox person="gordo" label="Gordo" color="blue" deds={gordoDeds} dedsTotal={gordoDedsTotal} bruto={gordoBruto}/>
        <DedsBox person="nat" label="Nat" color="pink" deds={natDeds} dedsTotal={natDedsTotal} bruto={natBruto}/>
      </div>

      {/* Verification */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center"><div className="text-[9px] text-gray-400 uppercase tracking-wider">Total giros BBVA</div><div className="text-sm font-medium mt-1">${fmt(gordoGiro+natGiro)}</div></div>
        <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center"><div className="text-[9px] text-gray-400 uppercase tracking-wider">Total descuentos</div><div className="text-sm font-medium mt-1">${fmt(gordoDedsTotal+natDedsTotal)}</div></div>
        <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center"><div className="text-[9px] text-gray-400 uppercase tracking-wider">Verificación</div><div className="text-sm font-medium mt-1 text-green-600">${fmt(gordoGiro+natGiro+gordoDedsTotal+natDedsTotal)} ✓</div></div>
      </div>
    </div>
  )
}
