'use client';
import {useEffect,useRef,useState} from 'react';
import {loadGoogleMaps,mapsErrorMessage} from '../../google-map-sdk.mjs';

export default function WorkPin({mapKey,mapId,value,onChange}) {
  const container=useRef(null),map=useRef(null),marker=useRef(null);
  const [error,setError]=useState(''),[loading,setLoading]=useState(true),[locating,setLocating]=useState(false),[attempt,setAttempt]=useState(0);
  useEffect(()=>{
    let disposed=false,listener;
    setLoading(true);setError('');
    loadGoogleMaps(mapKey).then(g=>{
      if(disposed)return;
      map.current=new g.Map(container.current,{center:{lat:20,lng:0},zoom:2,mapId,gestureHandling:'greedy',streetViewControl:false,mapTypeControl:false});
      marker.current=new g.marker.AdvancedMarkerElement({map:map.current,title:'Contractor work location'});
      listener=map.current.addListener('click',event=>{if(event.latLng)onChange({latitude:event.latLng.lat(),longitude:event.latLng.lng()});});
      setLoading(false);
    }).catch(error=>{if(!disposed){setLoading(false);setError(mapsErrorMessage(error));}});
    return()=>{disposed=true;listener?.remove();if(marker.current)marker.current.map=null;map.current=null;marker.current=null;};
  },[mapKey,mapId,onChange,attempt]);
  useEffect(()=>{
    if(value&&marker.current&&map.current){const point={lat:value.latitude,lng:value.longitude};marker.current.position=point;map.current.panTo(point);map.current.setZoom(16);}
  },[value,loading]);
  function locate(){
    if(!navigator.geolocation){setError('Current location is unavailable. Select a pin on the map.');return;}
    setLocating(true);setError('');
    navigator.geolocation.getCurrentPosition(position=>{onChange({latitude:position.coords.latitude,longitude:position.coords.longitude});setLocating(false);},()=>{setLocating(false);setError('Could not access current location. Select a pin on the map.');},{enableHighAccuracy:true,timeout:12000});
  }
  return <div className="contractor-work-pin">
    <p>Tap the map to choose the contractor’s work location, or use your current location.</p>
    <div ref={container} className="contractor-work-pin__map" aria-label="Choose contractor work location"/>
    {loading&&<p role="status">Loading map…</p>}
    {error&&<p role="alert">{error} <button type="button" onClick={()=>setAttempt(v=>v+1)}>Retry map</button></p>}
    <button type="button" className="button-secondary" disabled={loading||locating} onClick={locate}>{locating?'Finding location…':'Use my current location'}</button>
    {value&&<p role="status">Selected pin: {value.latitude.toFixed(6)}, {value.longitude.toFixed(6)}</p>}
  </div>;
}
