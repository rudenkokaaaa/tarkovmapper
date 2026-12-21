import React from 'react';
import {StartIntegration,StopIntegration,ToggleLargeMapWindow} from '../../wailsjs/go/main/App';
import {useApp} from '../context/AppContext';

export function MapPage(){
 const {refreshStatus}=useApp();
 const [error,setError]=React.useState('');
 const action=async(fn:()=>Promise<unknown>)=>{try{setError('');await fn();await refreshStatus()}catch(e){setError(String(e))}};
 return <div className="flex flex-col h-full min-h-0">
  <div className="flex flex-wrap gap-3 p-3 items-center border-b border-border-color">
   <strong>Карта рейда</strong>
   <button onClick={()=>action(StartIntegration)}>Начать отслеживание</button>
   <button onClick={()=>action(StopIntegration)}>Остановить</button>
   <button onClick={()=>action(ToggleLargeMapWindow)}>Карта в отдельном окне</button>
   <span role="alert" className="text-red-400">{error}</span>
  </div>
  <iframe title="Интерактивная карта" src="http://127.0.0.1:44444/nexus/local-map" className="flex-1 w-full border-0 min-h-0"/>
 </div>
}
