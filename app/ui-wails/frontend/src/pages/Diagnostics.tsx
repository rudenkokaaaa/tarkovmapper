import React from 'react';
import {DiagnosticReport} from '../../wailsjs/go/main/App';
export function Diagnostics(){
 const [report,setReport]=React.useState('');const [error,setError]=React.useState('');
 const refresh=async()=>{try{setReport(await DiagnosticReport());setError('')}catch(e){setError(String(e))}};
 React.useEffect(()=>{void refresh()},[]);
 return <div className="p-6"><h1 className="text-xl mb-4">Диагностика</h1>
 <p>Обезличенный отчёт содержит версии и состояния компонентов. Пароли, токены, игровые профили, координаты и локальные пути в него не включаются.</p>
 <div className="flex gap-4 my-4"><button onClick={refresh}>Обновить</button><button onClick={async()=>{try{await navigator.clipboard.writeText(report)}catch(e){setError(String(e))}}}>Скопировать отчёт</button></div>
 <p role="alert">{error}</p><pre className="whitespace-pre-wrap break-words">{report}</pre></div>
}
