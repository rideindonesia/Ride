import { useEffect, useState } from "react";

import { useLocation } from "wouter";
import DashboardMitra from "./DashboardMitra";
import { ServiceExperienceBanner } from "@/components/ServiceExperience";
import { TravelMapPicker, TravelRouteMap, TravelLiveTrackingMap } from "../components/TravelBookingMap";
import type { TravelGeoPoint } from "../components/TravelBookingMap";
type Listing={id:number;category:string;vehicle_type?:string;rental_mode?:string;title:string;description?:string;origin?:string;destination?:string;departure_at?:string;seats:number;available_seats?:number;price:number;provider_name:string;provider_profile_photo?:string;provider_rating?:number|string;provider_rating_count?:number;selected_vehicle_type?:string;selected_vehicle_brand?:string;selected_vehicle_model?:string;selected_vehicle_color?:string;selected_vehicle_plate?:string;selected_vehicle_photo_url?:string};
const money=(n:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n||0);
const pointFromBooking=(booking:any,prefix:"pickup"|"destination"):TravelGeoPoint|null=>{
 const rawLat=booking?.[prefix+"_lat"],rawLng=booking?.[prefix+"_lng"];
 if(rawLat===null||rawLat===undefined||rawLng===null||rawLng===undefined)return null;
 const lat=Number(rawLat),lng=Number(rawLng);
 if(!Number.isFinite(lat)||!Number.isFinite(lng))return null;
 return {lat,lng,address:String(booking?.[prefix+"_address"]||"Alamat tidak tersedia")};
};
const card:React.CSSProperties={background:"linear-gradient(180deg,#ffffff 0%,#fbfdff 100%)",border:"1px solid #e4edf2",borderRadius:22,padding:20,boxShadow:"0 12px 30px #102b460d",marginBottom:16};
const btn:React.CSSProperties={background:"linear-gradient(135deg,#168b78,#116b62)",color:"#fff",border:0,borderRadius:14,padding:"12px 18px",fontWeight:800,cursor:"pointer",boxShadow:"0 7px 16px #14796c2b",letterSpacing:".1px"};
const input:React.CSSProperties={width:"100%",padding:"13px 14px",border:"1px solid #dbe6eb",borderRadius:13,marginTop:7,marginBottom:14,boxSizing:"border-box",background:"#f9fcfd",color:"#163247",fontSize:14,outlineColor:"#168b78"};
export default function TravelHub(){
 const [location,go]=useLocation(); const rentalOnly=location.startsWith("/rental") || location.startsWith("/mitra/rental"); const partnerOnly=location.startsWith("/mitra/"); const travelPartner=partnerOnly&&!rentalOnly; const [tab,setTab]=useState(partnerOnly?(rentalOnly?"provider":"home"):rentalOnly?"rental":"schedule"),[providerOrdersView,setProviderOrdersView]=useState<"active"|"history">("active"),[items,setItems]=useState<Listing[]>([]),[mine,setMine]=useState<any[]>([]),[providerBookings,setProviderBookings]=useState<any[]>([]),[providerListings,setProviderListings]=useState<any[]>([]),[drivers,setDrivers]=useState<any[]>([]),[selectedDrivers,setSelectedDrivers]=useState<Record<number,number>>({}),[bookingDraft,setBookingDraft]=useState<any>(null),[draftPickup,setDraftPickup]=useState<TravelGeoPoint|null>(null),[draftDestination,setDraftDestination]=useState<TravelGeoPoint|null>(null),[bookingMapTarget,setBookingMapTarget]=useState<"pickup"|"destination"|null>(null),[bookingDetailId,setBookingDetailId]=useState<number|null>(null),[detailMapTarget,setDetailMapTarget]=useState<"pickup"|"destination"|null>(null),[bookingSubmitting,setBookingSubmitting]=useState(false),[paymentProgressPage,setPaymentProgressPage]=useState(false),[bookingFlowStep,setBookingFlowStep]=useState(1),[paymentProof,setPaymentProof]=useState<File|null>(null),[paymentError,setPaymentError]=useState(""),[paymentCreatedBookingId,setPaymentCreatedBookingId]=useState<number|null>(null),[paymentCreatedBooking,setPaymentCreatedBooking]=useState<any>(null),[paymentStatusBookingId,setPaymentStatusBookingId]=useState<number|null>(null),[paymentStatusBooking,setPaymentStatusBooking]=useState<any>(null),[paymentStatusTicket,setPaymentStatusTicket]=useState<any>(null),[paymentInstructions,setPaymentInstructions]=useState<any>({}),[notice,setNotice]=useState(""),[loading,setLoading]=useState(false),[partnerDashboard,setPartnerDashboard]=useState<any>(null),[partnerChartMode,setPartnerChartMode]=useState<"minggu"|"bulan">("minggu"),[regionTarget,setRegionTarget]=useState<"origin"|"destination"|null>(null),[regionLevel,setRegionLevel]=useState<"province"|"regency">("province"),[regionProvinces,setRegionProvinces]=useState<any[]>([]),[regionRegencies,setRegionRegencies]=useState<any[]>([]),[regionProvince,setRegionProvince]=useState<any>(null),[regionLoading,setRegionLoading]=useState(false),[regionSearch,setRegionSearch]=useState(""),[initialTravelVehicle,setInitialTravelVehicle]=useState<any>(null),[providerVehicles,setProviderVehicles]=useState<any[]>([]),[showVehicleForm,setShowVehicleForm]=useState(false),[vehicleSaving,setVehicleSaving]=useState(false),[newVehiclePhoto,setNewVehiclePhoto]=useState<File|null>(null),[newVehicleStnk,setNewVehicleStnk]=useState<File|null>(null),[newVehicleForm,setNewVehicleForm]=useState<any>({vehicleType:"car",vehicleBrand:"",vehicleModel:"",vehicleColor:"",plateNumber:""});
 const [driverForm,setDriverForm]=useState<any>({name:"",vehicleType:"car",vehicleBrand:"",vehicleModel:"",vehicleColor:"",plateNumber:""}); const [driverPhoto,setDriverPhoto]=useState<File|null>(null),[vehiclePhoto,setVehiclePhoto]=useState<File|null>(null),[simDocument,setSimDocument]=useState<File|null>(null),[stnkDocument,setStnkDocument]=useState<File|null>(null); const [form,setForm]=useState<any>({driverIds:[],category:rentalOnly?"rental":"schedule",title:"",origin:"",destination:"",price:"",seats:4,vehicleType:"car",rentalMode:"self_drive",city:"",departureAt:"",charterDate:"",charterAvailabilityMode:"24_hours",charterStartTime:"06:00",charterEndTime:"12:00",vehicleSelectionId:""}); const today=new Date().toISOString().slice(0,10); const tomorrow=new Date(Date.now()+86400000).toISOString().slice(0,10); const [searchOrigin,setSearchOrigin]=useState(""); const [searchDestination,setSearchDestination]=useState(""); const [travelDate,setTravelDate]=useState(today); const [charterSearchDate,setCharterSearchDate]=useState(()=>new Date().toLocaleDateString("sv-SE")); const [travelTime,setTravelTime]=useState("08:00"); const charterLocalToday=new Date().toLocaleDateString("sv-SE"); const activeSearchDate=tab==="charter"?charterSearchDate:travelDate; const setActiveSearchDate=(value:string)=>tab==="charter"?setCharterSearchDate(value):setTravelDate(value); const [searched,setSearched]=useState(false); const [filteredItems,setFilteredItems]=useState<Listing[]>([]);

 const load=async()=>{setLoading(true);try{if((rentalOnly && tab==="rental") || (!rentalOnly && ["schedule","charter"].includes(tab))){const r=await fetch("/api/travel/catalog?category="+tab,{credentials:"include"});const d=await r.json();setItems(d.listings??[]);}if((tab==="mine"||tab==="chat") && !partnerOnly){const r=await fetch("/api/travel/bookings/mine",{credentials:"include"});const d=await r.json();setMine(d.bookings??[]);}if((["home","orders","chat"].includes(tab)||(rentalOnly&&tab==="provider")) && partnerOnly){const [a,b,c,d]=await Promise.all([fetch("/api/travel/provider/bookings",{credentials:"include"}),fetch("/api/travel/provider/listings",{credentials:"include"}),fetch("/api/travel/provider/drivers",{credentials:"include"}),...(travelPartner&&tab==="home"?[fetch("/api/travel/provider/dashboard",{credentials:"include"})]:[])]);const x=await a.json(),y=await b.json(),z=await c.json();setProviderBookings(x.bookings??[]);setProviderListings(y.listings??[]);setDrivers(z.drivers??[]);if(travelPartner&&tab==="home"&&d){const stats=await d.json();if(d.ok)setPartnerDashboard(stats);}}}catch{setNotice("Gagal memuat data. Periksa koneksi atau sesi login.");}finally{setLoading(false)}};
 useEffect(()=>{load()},[tab]);
 useEffect(()=>{
  if(tab!=="chat")return;
  let active=true,busy=false;
  const refresh=async()=>{
   if(busy)return;
   busy=true;
   try{
    if(partnerOnly){
     const response=await fetch("/api/travel/provider/bookings",{credentials:"include",cache:"no-store"});
     if(response.ok){const data=await response.json();if(active)setProviderBookings(data.bookings??[]);}
    }else{
     const response=await fetch("/api/travel/bookings/mine",{credentials:"include",cache:"no-store"});
     if(response.ok){const data=await response.json();if(active)setMine(data.bookings??[]);}
    }
   }catch{}finally{busy=false;}
  };
  void refresh();
  const timer=window.setInterval(()=>{void refresh();},5000);
  return()=>{active=false;window.clearInterval(timer);};
 },[tab,partnerOnly]);
 useEffect(()=>{
  if(!travelPartner||!partnerOnly||tab!=="orders")return;
  let active=true,busy=false;
  const refresh=async()=>{
   if(busy)return;busy=true;
   try{
    const [response,listingsResponse]=await Promise.all([
     fetch("/api/travel/provider/bookings",{credentials:"include",cache:"no-store"}),
     fetch("/api/travel/provider/listings",{credentials:"include",cache:"no-store"})
    ]);
    if(!response.ok)return;
    const [data,listingsData]=await Promise.all([response.json(),listingsResponse.ok?listingsResponse.json():Promise.resolve(null)]);
    if(active){
     setProviderBookings(data.bookings??[]);
     if(listingsData)setProviderListings(listingsData.listings??[]);
    }
   }catch{}finally{busy=false;}
  };
  void refresh();
  const timer=window.setInterval(()=>{void refresh();},5000);
  return()=>{active=false;window.clearInterval(timer);};
 },[travelPartner,partnerOnly,tab]);

 const inTransitBookingIds=providerBookings
  .filter((booking:any)=>booking.category!=="rental"&&["pickup_started","pickup_arrived","picked_up","in_transit"].includes(booking.status))
  .map((booking:any)=>Number(booking.id))
  .filter((id:number)=>Number.isInteger(id)&&id>0);
 const inTransitTrackingKey=inTransitBookingIds.join(",");
 useEffect(()=>{
  if(!travelPartner||!inTransitTrackingKey){
   setDriverLiveLocation(null);
   setTrackingGpsError("");
   return;
  }
  if(!window.isSecureContext||!navigator.geolocation){
   setTrackingGpsError("GPS tidak tersedia. Aktifkan izin lokasi dan buka RIDE melalui koneksi aman.");
   return;
  }
  let active=true;
  let latest:GeolocationPosition|null=null;
  let sending=false;
  let lastSentAt=0;
  const bookingIds=inTransitTrackingKey.split(",").map(Number).filter(Number.isFinite);
  const publish=async(position:GeolocationPosition)=>{
   if(!active||sending)return;
   sending=true;
   const coords=position.coords;
   const payload={
    latitude:coords.latitude,longitude:coords.longitude,
    accuracy:Number.isFinite(coords.accuracy)?coords.accuracy:null,
    heading:Number.isFinite(coords.heading as number)?coords.heading:null,
    speed:Number.isFinite(coords.speed as number)?coords.speed:null
   };
   try{
    const results=await Promise.all(bookingIds.map(id=>fetch("/api/travel/provider/bookings/"+id+"/live-location",{
     method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)
    })));
    const rejected=results.find(response=>!response.ok);
    if(rejected&&rejected.status===401&&active)setTrackingGpsError("Sesi mitra berakhir. Login kembali untuk melanjutkan pelacakan lokasi.");
   }catch{
    if(active)setTrackingGpsError("Koneksi lokasi terputus. RIDE akan mencoba mengirim posisi kembali.");
   }finally{sending=false;}
  };
  const watchId=navigator.geolocation.watchPosition(position=>{
   latest=position;
   if(!active)return;
   setDriverLiveLocation({lat:position.coords.latitude,lng:position.coords.longitude,accuracy:Number.isFinite(position.coords.accuracy)?position.coords.accuracy:null,updatedAt:Date.now()});
   setTrackingGpsError("");
   if(Date.now()-lastSentAt>=4500){lastSentAt=Date.now();void publish(position);}
  },error=>{
   if(!active)return;
   const message=error.code===error.PERMISSION_DENIED
    ?"Izin GPS ditolak. Aktifkan izin Lokasi untuk RIDE agar penumpang dapat melacak kendaraan."
    :error.code===error.TIMEOUT
    ?"GPS belum mendapatkan posisi. Pastikan GPS aktif dan perangkat memiliki sinyal lokasi."
    :"Lokasi GPS belum tersedia. Periksa pengaturan lokasi perangkat.";
   setTrackingGpsError(message);
  },{enableHighAccuracy:true,maximumAge:2000,timeout:20000});
  const timer=window.setInterval(()=>{
   if(latest&&Date.now()-lastSentAt>=4500){lastSentAt=Date.now();void publish(latest);}
  },5000);
  return()=>{
   active=false;
   navigator.geolocation.clearWatch(watchId);
   window.clearInterval(timer);
  };
 },[travelPartner,inTransitTrackingKey]);

 const [chatBookingId,setChatBookingId]=useState<number|null>(null),[travelChatCollapsed,setTravelChatCollapsed]=useState(false),[travelChatSubTab,setTravelChatSubTab]=useState<"active"|"history">("active"),[travelMessages,setTravelMessages]=useState<any[]>([]),[travelChatDraft,setTravelChatDraft]=useState(""),[chatSending,setChatSending]=useState(false),[mitraProfile,setMitraProfile]=useState<any>(null),[customerHeaderName,setCustomerHeaderName]=useState(""),[previewImage,setPreviewImage]=useState<{src:string;alt:string}|null>(null),[driverLiveLocation,setDriverLiveLocation]=useState<{lat:number;lng:number;accuracy:number|null;updatedAt:number}|null>(null),[trackingGpsError,setTrackingGpsError]=useState(""),[expandedPassengerGroups,setExpandedPassengerGroups]=useState<Record<string,boolean>>({}),[passengerMapBooking,setPassengerMapBooking]=useState<any|null>(null);
 const selectedTravelChatBooking=(travelPartner?providerBookings:mine).find((item:any)=>Number(item.id)===Number(chatBookingId));const travelChatPaymentReady=selectedTravelChatBooking?.payment_status==="paid";const travelChatReadOnly=travelChatSubTab==="history"||!!selectedTravelChatBooking&&["completed","rejected","cancelled","no_show"].includes(String(selectedTravelChatBooking.status));
 const openTravelChat=(id:number)=>{const booking=(travelPartner?providerBookings:mine).find((item:any)=>Number(item.id)===Number(id));if(!booking||booking.payment_status!=="paid"){setNotice("Chat dan telepon tersedia setelah admin memverifikasi pembayaran.");return;}setChatBookingId(id);setTravelChatCollapsed(false);setTravelMessages([]);setTravelChatDraft("");setTravelChatSubTab(["completed","rejected","cancelled","no_show"].includes(String(booking.status))?"history":"active");setTab("chat");};
 const sendTravelChat=async()=>{if(!chatBookingId||!travelChatDraft.trim()||chatSending||travelChatReadOnly||!travelChatPaymentReady)return;setChatSending(true);try{const r=await fetch("/api/travel/bookings/"+chatBookingId+"/messages",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:travelChatDraft.trim()})});const d=await r.json();if(!r.ok){setNotice(d.error||"Pesan gagal dikirim.");return;}setTravelMessages(prev=>[...prev,d.message]);setTravelChatDraft("");}catch{setNotice("Koneksi chat bermasalah.");}finally{setChatSending(false);}};
 useEffect(()=>{if(!chatBookingId||!travelChatPaymentReady){setTravelMessages([]);return;}let active=true;const refresh=async()=>{try{const r=await fetch("/api/travel/bookings/"+chatBookingId+"/messages",{credentials:"include",cache:"no-store"});if(r.ok){const d=await r.json();if(active)setTravelMessages(Array.isArray(d.messages)?d.messages:[]);}}catch{}};void refresh();if(travelChatReadOnly)return()=>{active=false;};const timer=setInterval(()=>{void refresh();},3500);return()=>{active=false;clearInterval(timer);};},[chatBookingId,travelChatReadOnly,travelChatPaymentReady]);
 useEffect(()=>{if(travelPartner){fetch("/api/mitra/profile-detail",{credentials:"include"}).then(r=>r.json()).then(d=>setMitraProfile(d)).catch(()=>{});}},[travelPartner]);useEffect(()=>{if(!partnerOnly){fetch("/api/auth/me?role=pengguna",{credentials:"include"}).then(r=>r.json()).then(d=>{if(d?.id)setCustomerHeaderName(d.name||"Pengguna RIDE");}).catch(()=>{});}},[partnerOnly]);useEffect(()=>{if(travelPartner&&(tab==="profile"||tab==="home"||tab==="schedule"||tab==="charter"||tab==="create")){fetch("/api/travel/provider/vehicles",{credentials:"include"}).then(r=>r.json()).then(d=>{setInitialTravelVehicle(d.initialVehicle??null);setProviderVehicles(d.vehicles??[]);}).catch(()=>setNotice("Daftar kendaraan gagal dimuat."));}},[travelPartner,tab]);useEffect(()=>{fetch("/api/travel/payment-instructions?scope="+(rentalOnly?"rental":"travel")).then(r=>r.json()).then(setPaymentInstructions).catch(()=>{});},[rentalOnly]);
 useEffect(()=>{
  if(paymentStatusBookingId===null)return;
  let active=true,busy=false,ticketReady=false;
  const refresh=async()=>{
   if(busy)return;
   busy=true;
   try{
    const r=await fetch("/api/travel/bookings/mine",{credentials:"include",cache:"no-store"});
    if(!r.ok)return;
    const d=await r.json();
    const booking=(d.bookings??[]).find((b:any)=>Number(b.id)===paymentStatusBookingId);
    if(!active||!booking)return;
    setPaymentStatusBooking(booking);
    setMine(d.bookings??[]);
    if(booking.payment_status==="paid"&&!ticketReady){
     const ticketResponse=await fetch("/api/travel/bookings/"+paymentStatusBookingId+"/ticket",{credentials:"include",cache:"no-store"});
     const ticketData=await ticketResponse.json().catch(()=>({}));
     if(active&&ticketResponse.ok&&ticketData.ticket){setPaymentStatusTicket(ticketData.ticket);ticketReady=true;}
    }
   }catch{}finally{busy=false;}
  };
  refresh();
  const timer=window.setInterval(refresh,5000);
  return()=>{active=false;window.clearInterval(timer);};
 },[paymentStatusBookingId]);
 const submitBooking=async(draft:any,pickup:TravelGeoPoint|null=null,destination:TravelGeoPoint|null=null,proofFile:File|null=null)=>{
  if(bookingSubmitting)return;
  const item=draft.item as Listing;
  const isTravel=item.category!=="rental";
  if(isTravel&&(!pickup||!destination)){setPaymentError("Titik jemput dan titik antar wajib dipilih melalui peta.");return;}
  if(isTravel&&!proofFile){setPaymentError("Silakan unggah foto bukti transfer sebelum konfirmasi pesanan.");return;}
  setBookingSubmitting(true);
  setPaymentProgressPage(isTravel);
  setPaymentError("");
  const body:any={listingId:item.id,quantity:draft.quantity,paymentMethod:draft.paymentMethod,...(draft.driverId?{driverId:draft.driverId}:{}),...(item.category==="charter"&&draft.requestedDepartureAt?{requestedDepartureAt:draft.requestedDepartureAt}:{})};
  if(isTravel&&pickup&&destination){
   body.pickupAddress=pickup.address;body.pickupLat=pickup.lat;body.pickupLng=pickup.lng;
   body.destinationAddress=destination.address;body.destinationLat=destination.lat;body.destinationLng=destination.lng;
  }
  if(item.category==="rental"){body.startDate=draft.startDate;body.endDate=draft.endDate;}
  try{
   let createdId=Number(paymentCreatedBookingId||0);
   let bookingData:any=paymentCreatedBooking;
   if(!createdId){
    const r=await fetch("/api/travel/bookings",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
    const d=await r.json().catch(()=>({}));
    if(!r.ok){
     setPaymentError(d.error||"Pesanan belum berhasil dibuat. Periksa data perjalanan dan coba lagi.");
     setPaymentProgressPage(false);
     return;
    }
    createdId=Number(d.booking?.id);
    bookingData=d.booking??null;
    if(!Number.isInteger(createdId)||createdId<=0){
     setPaymentError("Server belum mengembalikan kode pesanan yang valid. Silakan coba lagi.");
     setPaymentProgressPage(false);
     return;
    }
    if(isTravel){
     setPaymentCreatedBookingId(createdId);
     setPaymentCreatedBooking(bookingData??{id:createdId,payment_status:"unpaid",booking_code:""});
    }
   }
   if(isTravel&&createdId&&proofFile){
    const fd=new FormData();fd.append("proof",proofFile);
    const proofResponse=await fetch("/api/travel/bookings/"+createdId+"/payment-proof",{method:"POST",credentials:"include",body:fd});
    const proofResult=await proofResponse.json().catch(()=>({}));
    if(!proofResponse.ok){
     setPaymentError("Pesanan "+(bookingData?.booking_code||("#"+createdId))+" sudah dibuat, tetapi bukti transfer belum berhasil diunggah. "+(proofResult.error||"Silakan coba unggah kembali; pesanan tidak akan dibuat ulang."));
     setPaymentProgressPage(false);
     return;
    }
    setPaymentStatusBookingId(createdId);
    setPaymentProgressPage(false);
    setPaymentStatusBooking(bookingData??{id:createdId,payment_status:"pending_verification",booking_code:""});
    setPaymentStatusTicket(null);
    setPaymentCreatedBookingId(null);
    setPaymentCreatedBooking(null);
    setNotice("");
   }else if(!isTravel){
    setNotice("Pesanan berhasil dibuat.");
   }
   setBookingDraft(null);setBookingFlowStep(1);setPaymentProof(null);setPaymentError("");setBookingMapTarget(null);setDraftPickup(null);setDraftDestination(null);setDetailMapTarget(null);
   setBookingDetailId(createdId||null);setTab("mine");
  }catch{
   setPaymentError("Koneksi terputus saat mengirim pesanan atau bukti transfer. Periksa koneksi lalu coba kembali.");
   setPaymentProgressPage(false);
  }finally{setBookingSubmitting(false);}
 };
 const book=async(item:Listing)=>{
  const availableDrivers=Array.isArray((item as any).drivers)?(item as any).drivers:[];
  const driverId=item.category==="rental"?(selectedDrivers[item.id]||Number(availableDrivers[0]?.id)||null):(Number(availableDrivers[0]?.id)||null);
  if(item.category==="rental"&&availableDrivers.length&&!driverId){setNotice("Silakan pilih driver Rental terlebih dahulu.");return;}
  if(item.category!=="rental"&&!driverId){setNotice("Mitra belum menambahkan driver pada jadwal ini. Silakan pilih jadwal mitra lain.");return;}
  if(item.category!=="rental"){
   setDraftPickup(null);
   setDraftDestination(null);
   setBookingFlowStep(2);
   setPaymentProof(null);
   setPaymentError("");
   setPaymentCreatedBookingId(null);
   setPaymentCreatedBooking(null);
   setBookingDraft({item,quantity:1,paymentMethod:"transfer",driverId,...(item.category==="charter"?{requestedDepartureAt:travelDate+"T"+travelTime}:{})});
   return;
  }
  const quantityInput=prompt("Jumlah unit:","1");if(quantityInput===null)return;
  const quantity=Math.max(1,Math.floor(Number(quantityInput)||0));if(!quantity){setNotice("Jumlah unit harus lebih dari nol.");return;}
  const paymentInput=prompt("Metode pembayaran: qris / transfer / ewallet","transfer");if(paymentInput===null)return;
  const paymentMethod=paymentInput.toLowerCase().trim();
  if(!["qris","transfer","ewallet"].includes(paymentMethod)){setNotice("Metode pembayaran tidak dikenali.");return;}
  const start=prompt("Tanggal mulai (YYYY-MM-DD):");if(!start)return;
  const end=prompt("Tanggal selesai (YYYY-MM-DD):");if(!end)return;
  await submitBooking({item,quantity,paymentMethod,driverId,startDate:start,endDate:end});
 };
 const [creatingListing,setCreatingListing]=useState(false); const create=async(e:React.FormEvent)=>{e.preventDefault();if(creatingListing)return;if(travelPartner&&["schedule","charter"].includes(form.category)&&!form.vehicleSelectionId){setNotice("Pilih kendaraan yang akan digunakan untuk jadwal travel.");return;}if(form.category==="charter"&&(!form.charterDate||(form.charterAvailabilityMode==="specific_hours"&&(!form.charterStartTime||!form.charterEndTime||form.charterStartTime>=form.charterEndTime)))){setNotice("Lengkapi tanggal dan jam operasional Carter. Jam selesai harus setelah jam mulai.");return;}setCreatingListing(true);try{const r=await fetch("/api/travel/listings",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({...form,title:form.category==="rental"?(form.city||"Layanan Rental"):`${form.origin} → ${form.destination}`,category:rentalOnly?"rental":form.category,price:Number(form.price),seats:Number(form.seats),driverIds:[]})});const d=await r.json();setNotice(r.ok?"Layanan berhasil dipublikasikan.":d.error||"Tidak dapat menyimpan layanan.");if(r.ok){setForm({...form,title:"",origin:"",destination:"",price:"",vehicleSelectionId:""});if(travelPartner)setTab("home");load();}}catch{setNotice("Publikasi gagal karena koneksi. Periksa daftar layanan sebelum mencoba lagi.");}finally{setCreatingListing(false);}};
 const createDriver=async(e:React.FormEvent)=>{e.preventDefault();const fd=new FormData();Object.entries(driverForm).forEach(([k,v])=>fd.append(k,String(v)));if(driverPhoto)fd.append("photo",driverPhoto);if(vehiclePhoto)fd.append("vehiclePhoto",vehiclePhoto);if(simDocument)fd.append("simDocument",simDocument);if(stnkDocument)fd.append("stnkDocument",stnkDocument);const r=await fetch("/api/travel/provider/drivers",{method:"POST",credentials:"include",body:fd});const d=await r.json();setNotice(r.ok?"Profil driver berhasil disimpan.":d.error||"Gagal menyimpan driver.");if(r.ok){setDriverForm({name:"",vehicleType:"car",vehicleBrand:"",vehicleModel:"",vehicleColor:"",plateNumber:""});setDriverPhoto(null);setVehiclePhoto(null);setSimDocument(null);setStnkDocument(null);load();}};
const changeStatus=async(id:number,status:string)=>{
 try{
  const response=await fetch("/api/travel/provider/bookings/"+id,{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){setNotice(data.error||"Status pesanan gagal diperbarui.");}
  else{
   const messages:Record<string,string>={accepted:"Pesanan diterima. Mitra dapat mulai menuju titik jemput penumpang.",pickup_started:"Mitra mulai menuju titik jemput penumpang.",pickup_arrived:"Mitra tiba di titik jemput. Masa tunggu 5 menit dimulai.",picked_up:"Penumpang ditandai sudah dijemput. Lanjutkan penjemputan penumpang lain.",no_show:"Penumpang ditandai tidak hadir. Kursi kembali tersedia untuk jadwal.",awaiting_customer_confirmation:"Permintaan konfirmasi pengantaran dikirim kepada penumpang."};
   setNotice(messages[status]||"Status pesanan diperbarui.");
  }
 }catch{setNotice("Koneksi bermasalah. Status pesanan belum dapat diperbarui.");}
 await load();
};
const startScheduledTrip=async(listingId:number)=>{
 try{
  const response=await fetch("/api/travel/provider/listings/"+listingId+"/start-trip",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){setNotice(data.error||"Perjalanan belum dapat dimulai.");}
  else{setTrackingGpsError("");setNotice("Semua penumpang sudah dijemput. Perjalanan menuju tujuan dimulai dan GPS aktif.");}
 }catch{setNotice("Koneksi bermasalah. Perjalanan belum dapat dimulai.");}
 await load();
};
 const formatThousands=(value:unknown)=>{const digits=String(value??"").replace(/\D/g,"");return digits?digits.replace(/\B(?=(\d{3})+(?!\d))/g,"."):"";};
 const field=(key:string,label:string,type="text")=><label style={{display:"block",fontSize:12,fontWeight:700,color:"#415466"}}>{label}<input type={key==="price"?"text":type} inputMode={key==="price"?"numeric":undefined} value={key==="price"?formatThousands(form[key]):form[key]??""} onChange={e=>setForm({...form,[key]:key==="price"?e.target.value.replace(/\D/g,""):e.target.value})} style={input}/></label>;
 const isTerminalTravelBooking=(booking:any)=>["completed","rejected","cancelled","no_show"].includes(String(booking.status||""));
 const allTravelGroupsMap=new Map<string,any[]>();
 providerBookings.filter((booking:any)=>booking.category!=="rental").forEach((booking:any)=>{
  const key=String(booking.listing_id??booking.id);
  const group=allTravelGroupsMap.get(key)??[];
  group.push(booking);
  allTravelGroupsMap.set(key,group);
 });
 const visibleTravelGroups=Array.from(allTravelGroupsMap.entries()).map(([key,members])=>({key,members}))
  .filter(({members})=>providerOrdersView==="active"
   ?members.some((booking:any)=>!isTerminalTravelBooking(booking))
   :members.every((booking:any)=>isTerminalTravelBooking(booking)));
 const activeTravelListings=providerListings.filter((listing:any)=>listing.category!=="rental"&&listing.is_active);
 const closedTravelListings=providerListings.filter((listing:any)=>listing.category!=="rental"&&!listing.is_active&&Number(listing.online_seats||0)===0);
 const passengerMapPickup=passengerMapBooking?pointFromBooking(passengerMapBooking,"pickup"):null;
 const passengerMapDestination=passengerMapBooking?pointFromBooking(passengerMapBooking,"destination"):null;
 const passengerPickupAddress=String(passengerMapBooking?.pickup_address||passengerMapPickup?.address||"").trim();
 const passengerDestinationAddress=String(passengerMapBooking?.destination_address||passengerMapDestination?.address||"").trim();
 const passengerPickupQuery=passengerMapPickup?passengerMapPickup.lat+","+passengerMapPickup.lng:passengerPickupAddress;
 const passengerDestinationQuery=passengerMapDestination?passengerMapDestination.lat+","+passengerMapDestination.lng:passengerDestinationAddress;
 const passengerPickupNavigationUrl=passengerPickupQuery?"https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(passengerPickupQuery)+"&travelmode=driving&dir_action=navigate":"";
 const passengerDestinationNavigationUrl=passengerDestinationQuery?"https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(passengerDestinationQuery)+"&travelmode=driving&dir_action=navigate":"";
 const approvedTravelVehicles=[...(initialTravelVehicle?[{...initialTravelVehicle,selection_key:initialTravelVehicle.id}]:[]),...providerVehicles.filter((v:any)=>v.status==="approved").map((v:any)=>({...v,selection_key:"additional-"+v.id}))];const selectedTravelVehicle=approvedTravelVehicles.find((v:any)=>v.selection_key===form.vehicleSelectionId)||null;
 const travelChart=partnerChartMode==="minggu"?(partnerDashboard?.weeklyChart??[]):(partnerDashboard?.monthlyChart??[]);const travelChartTotal=travelChart.reduce((n:number,x:any)=>n+Number(x.value||0),0);const travelChartBest=Math.max(0,...travelChart.map((x:any)=>Number(x.value)||0));
 const submitNewTravelVehicle=async(e:React.FormEvent)=>{e.preventDefault();if(!newVehiclePhoto||!newVehicleStnk||vehicleSaving)return;setVehicleSaving(true);try{const fd=new FormData();Object.entries(newVehicleForm).forEach(([k,v])=>fd.append(k,String(v)));fd.append("vehiclePhoto",newVehiclePhoto);fd.append("stnkDocument",newVehicleStnk);const r=await fetch("/api/travel/provider/vehicles",{method:"POST",credentials:"include",body:fd});const d=await r.json();setNotice(r.ok?"Kendaraan berhasil ditambahkan.":d.error||"Kendaraan gagal disimpan.");if(r.ok){setNewVehicleForm({vehicleType:"car",vehicleBrand:"",vehicleModel:"",vehicleColor:"",plateNumber:""});setNewVehiclePhoto(null);setNewVehicleStnk(null);setShowVehicleForm(false);const fresh=await fetch("/api/travel/provider/vehicles",{credentials:"include"});if(fresh.ok){const list=await fresh.json();setInitialTravelVehicle(list.initialVehicle??null);setProviderVehicles(list.vehicles??[]);}}}catch{setNotice("Koneksi bermasalah saat menyimpan kendaraan.");}finally{setVehicleSaving(false);}}; 
 const travelFlowSteps=[{id:1,label:"Jadwal",icon:"📅"},{id:2,label:"Lokasi",icon:"📍"},{id:3,label:"Konfirmasi",icon:"📋"},{id:4,label:"Bayar",icon:"💳"}];
 const renderTravelStepper=(activeStep:number)=><nav aria-label="Tahapan pemesanan RIDE Travel" style={{display:"flex",alignItems:"flex-start",gap:2,width:"100%",maxWidth:620,margin:"14px auto 0",padding:"0 2px",boxSizing:"border-box"}}>
 {travelFlowSteps.map((step,index)=><div key={step.id} style={{display:"flex",alignItems:"flex-start",flex:index===3?"0 0 25%":"1 1 0",minWidth:0}}>
  <button type="button" disabled={step.id>=activeStep} onClick={()=>{if(step.id===1){setBookingDraft(null);setBookingFlowStep(1);}else setBookingFlowStep(step.id);}} style={{width:"100%",minWidth:0,padding:0,border:0,background:"transparent",display:"flex",flexDirection:"column",alignItems:"center",gap:4,color:step.id<=activeStep?"#fff":"rgba(255,255,255,.58)",cursor:step.id<activeStep?"pointer":"default"}}>
   <span style={{width:34,height:34,borderRadius:"50%",boxSizing:"border-box",display:"grid",placeItems:"center",background:step.id===activeStep?"#fff":step.id<activeStep?"#17866f":"rgba(255,255,255,.12)",border:step.id===activeStep?"2px solid #fff":"2px solid rgba(255,255,255,.35)",fontSize:16,color:step.id===activeStep?"#163c53":"#fff"}}>{step.id<activeStep?"✓":step.icon}</span>
   <span style={{fontSize:9,fontWeight:step.id===activeStep?900:600,lineHeight:1.15,textAlign:"center",whiteSpace:"nowrap"}}>{step.label}</span>
  </button>
  {index<3&&<div aria-hidden="true" style={{height:2,flex:"1 1 auto",minWidth:5,margin:"16px 1px 0",background:step.id<activeStep?"#42b99a":"rgba(255,255,255,.28)",borderRadius:2}}/>}
 </div>)}
 </nav>;
 const selectedFlowDriver=(bookingDraft?.item?.drivers??[]).find((d:any)=>Number(d.id)===Number(bookingDraft?.driverId))||null;
 const selectedFlowDriverPhoto=selectedFlowDriver?.photo_url||bookingDraft?.item?.provider_profile_photo||"";
 const selectedFlowVehiclePhoto=selectedFlowDriver?.vehicle_photo_url||bookingDraft?.item?.selected_vehicle_photo_url||"";
 return <div style={{height:"100dvh",minHeight:0,overflowY:"auto",overflowX:"hidden",WebkitOverflowScrolling:"touch",touchAction:"pan-y",overscrollBehaviorY:"contain",background:travelPartner?"#f0f4f8":"radial-gradient(ellipse at 85% 0%,#d7f0eb 0%,transparent 34%),linear-gradient(180deg,#f4f8fa 0%,#edf3f6 100%)",fontFamily:"Inter,Arial,sans-serif",paddingBottom:travelPartner?112:48,color:"#163247"}}>
 {(paymentProgressPage||paymentStatusBookingId!==null)&&<div style={{position:"fixed",inset:0,zIndex:26000,width:"100vw",height:"100dvh",background:"#f7fafb",overflowY:"auto",overflowX:"hidden",WebkitOverflowScrolling:"touch",padding:"max(22px, env(safe-area-inset-top)) 18px max(26px, env(safe-area-inset-bottom))",boxSizing:"border-box"}}>
  <section style={{maxWidth:620,margin:"0 auto",background:"#fff",border:"1px solid #e3ecef",borderRadius:22,padding:20,boxShadow:"0 14px 34px #102b4610"}}>
   {paymentProgressPage&&paymentStatusBookingId===null?<>
    <div style={{width:62,height:62,borderRadius:20,background:"#eaf4f2",display:"grid",placeItems:"center",fontSize:30,marginBottom:15}}>⏳</div>
    <div style={{fontSize:12,fontWeight:900,letterSpacing:1,color:"#168b78"}}>PROSES PEMBAYARAN</div>
    <h2 style={{fontSize:25,fontWeight:900,color:"#173247",margin:"7px 0 8px"}}>Mengirim Pesanan & Bukti Pembayaran</h2>
    <p style={{fontSize:14,color:"#647789",lineHeight:1.65}}>Pesanan sedang dibuat dan foto bukti transfer sedang dikirim ke sistem RIDE. Setelah berhasil, halaman ini otomatis beralih ke status menunggu verifikasi admin.</p>
    <div style={{marginTop:18,padding:14,borderRadius:14,background:"#f2f8f7",color:"#315d56",fontSize:13,fontWeight:700,textAlign:"center"}}>Mohon jangan tutup aplikasi selama proses berlangsung.</div>
   </>:paymentStatusTicket?<>
    <div style={{width:58,height:58,borderRadius:18,background:"#e2f7ed",display:"grid",placeItems:"center",fontSize:30,marginBottom:14}}>🎟️</div>
    <div style={{fontSize:12,fontWeight:900,letterSpacing:1,color:"#16805f"}}>PEMBAYARAN TERVERIFIKASI</div>
    <h2 style={{fontSize:25,fontWeight:900,color:"#173247",margin:"7px 0 8px"}}>E-Tiket Travel Terbit!</h2>
    <p style={{fontSize:14,color:"#647789",lineHeight:1.6,margin:"0 0 16px"}}>Admin telah mengonfirmasi pembayaran Anda. E-tiket sudah aktif dan dapat ditunjukkan kepada mitra saat keberangkatan.</p>
    <div style={{border:"2px solid #168b78",borderRadius:16,padding:16,background:"linear-gradient(145deg,#effaf6,#fff)"}}>
     <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><b style={{fontSize:12,letterSpacing:1,color:"#176b5e"}}>E-TIKET TRAVEL</b><span style={{fontSize:10,fontWeight:900,color:"#13734f",background:"#def5e9",padding:"5px 8px",borderRadius:20}}>TERVERIFIKASI</span></div>
     <div style={{fontSize:23,fontWeight:900,letterSpacing:1,color:"#173247",marginTop:9,overflowWrap:"anywhere"}}>{paymentStatusTicket.booking_code}</div>
     <div style={{height:1,background:"#cfe6dc",margin:"13px 0"}}/>
     <div style={{fontSize:12,color:"#738592"}}>Nama Mitra</div><b style={{fontSize:15,color:"#173247"}}>{paymentStatusTicket.provider_name||paymentStatusBooking?.provider_name||"Mitra Travel"}</b>
     <div style={{fontSize:12,color:"#738592",marginTop:11}}>Rute Perjalanan</div><b style={{fontSize:15,color:"#173247"}}>{paymentStatusTicket.origin} → {paymentStatusTicket.destination}</b>
     <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginTop:12}}>
      <div><div style={{fontSize:12,color:"#738592"}}>Penumpang</div><b style={{fontSize:14}}>{paymentStatusTicket.quantity||1} orang</b></div>
      <div><div style={{fontSize:12,color:"#738592"}}>Total Pembayaran</div><b style={{fontSize:14}}>{money(Number(paymentStatusTicket.total_amount||0))}</b></div>
      <div><div style={{fontSize:12,color:"#738592"}}>Driver</div><b style={{fontSize:14}}>{paymentStatusTicket.driver_name||"Sesuai penugasan mitra"}</b></div>
      <div><div style={{fontSize:12,color:"#738592"}}>Kendaraan</div><b style={{fontSize:14}}>{[paymentStatusTicket.selected_vehicle_brand||paymentStatusTicket.driver_vehicle_brand,paymentStatusTicket.selected_vehicle_model||paymentStatusTicket.driver_vehicle_model,paymentStatusTicket.selected_vehicle_plate||paymentStatusTicket.driver_plate_number].filter(Boolean).join(" · ")||"Lihat detail dengan mitra"}</b></div>
     </div>
     {paymentStatusTicket.category==="charter"&&paymentStatusTicket.charter_date?<div style={{marginTop:12}}><div style={{fontSize:12,color:"#738592"}}>Jadwal Keberangkatan</div><b style={{fontSize:14}}>{new Date(String(paymentStatusTicket.charter_date).slice(0,10)+"T00:00:00").toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"})} · {paymentStatusTicket.requested_departure_time||"--:--"}</b></div>:paymentStatusTicket.departure_at&&<div style={{marginTop:12}}><div style={{fontSize:12,color:"#738592"}}>Jadwal Keberangkatan</div><b style={{fontSize:14}}>{new Date(paymentStatusTicket.departure_at).toLocaleString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit"})}</b></div>}
     <div style={{marginTop:12}}><div style={{fontSize:12,color:"#738592"}}>Titik Jemput</div><b style={{fontSize:13}}>{paymentStatusTicket.pickup_address||"Sesuai kesepakatan dengan mitra"}</b></div>
     <div style={{marginTop:9}}><div style={{fontSize:12,color:"#738592"}}>Titik Antar</div><b style={{fontSize:13}}>{paymentStatusTicket.destination_address||"Sesuai rute perjalanan"}</b></div>
    </div>
   </>:paymentStatusBooking?.payment_status==="rejected"?<>
    <div style={{width:58,height:58,borderRadius:18,background:"#fff1ed",display:"grid",placeItems:"center",fontSize:30,marginBottom:14}}>⚠️</div>
    <div style={{fontSize:12,fontWeight:900,letterSpacing:1,color:"#b34e35"}}>PEMERIKSAAN PEMBAYARAN</div>
    <h2 style={{fontSize:24,fontWeight:900,color:"#173247",margin:"7px 0 8px"}}>Bukti Pembayaran Ditolak</h2>
    <p style={{fontSize:14,color:"#647789",lineHeight:1.6}}>Admin belum dapat memverifikasi bukti transfer. Silakan buka menu Pesanan untuk memeriksa status dan mengirim ulang bukti pembayaran.</p>
    <div style={{padding:13,borderRadius:12,background:"#fff7f3",border:"1px solid #f2d8cd",fontSize:13}}>Kode pesanan: <b>{paymentStatusBooking?.booking_code||"—"}</b></div>
   </>:<>
    <div style={{width:62,height:62,borderRadius:20,background:"#eaf4f2",display:"grid",placeItems:"center",fontSize:30,marginBottom:15}}>⏳</div>
    <div style={{fontSize:12,fontWeight:900,letterSpacing:1,color:"#168b78"}}>PESANAN BERHASIL DIKIRIM</div>
    <h2 style={{fontSize:25,fontWeight:900,color:"#173247",margin:"7px 0 8px"}}>Menunggu Verifikasi Admin</h2>
    <p style={{fontSize:14,color:"#647789",lineHeight:1.65,margin:"0 0 18px"}}>Bukti transfer Anda sudah diterima. Admin sedang memeriksa pembayaran. Mohon tunggu, e-tiket akan terbit otomatis di halaman ini setelah pembayaran disetujui.</p>
    <div style={{padding:15,borderRadius:14,border:"1px solid #e0ece8",background:"#f7fbfa"}}>
     <div style={{fontSize:11,color:"#7a8d98",fontWeight:800}}>KODE PESANAN</div>
     <div style={{fontSize:20,fontWeight:900,letterSpacing:1,color:"#173247",marginTop:4}}>{paymentStatusBooking?.booking_code||"Sedang memuat kode..."}</div>
     <div style={{fontSize:13,fontWeight:800,color:"#24465b",marginTop:10}}>{paymentStatusBooking?.origin||""} → {paymentStatusBooking?.destination||""}</div>
     <div style={{fontSize:12,color:"#647789",marginTop:5}}>{paymentStatusBooking?.provider_name||"Mitra Travel"} · {paymentStatusBooking?.quantity||1} penumpang</div>
     <div style={{display:"inline-flex",alignItems:"center",gap:7,marginTop:13,padding:"7px 10px",borderRadius:20,background:"#fff4d8",color:"#8a5c0a",fontSize:11,fontWeight:900}}>● MENUNGGU VERIFIKASI</div>
    </div>
    <div style={{fontSize:12,color:"#81909b",marginTop:15,textAlign:"center"}}>Status pembayaran diperiksa otomatis setiap beberapa detik.</div>
    <button type="button" onClick={()=>go("/dashboard/pengguna")} style={{...btn,width:"100%",marginTop:18,padding:13}}>← Kembali ke Dashboard</button>
   </>}
   {paymentStatusTicket&&<button type="button" onClick={()=>{setPaymentStatusBookingId(null);setPaymentStatusBooking(null);setPaymentStatusTicket(null);setBookingDetailId(Number(paymentStatusBookingId));setTab("mine");}} style={{...btn,width:"100%",marginTop:16}}>Kembali ke Pesanan</button>}
   {paymentStatusBooking?.payment_status==="rejected"&&<button type="button" onClick={()=>{setPaymentStatusBookingId(null);setPaymentStatusBooking(null);setPaymentStatusTicket(null);setBookingDetailId(Number(paymentStatusBookingId));setTab("mine");}} style={{...btn,width:"100%",marginTop:16}}>Lihat Pesanan & Unggah Ulang Bukti</button>}
  </section>
 </div>}

 {bookingDraft&&<div style={{position:"fixed",inset:0,zIndex:25000,width:"100vw",height:"100dvh",background:"#f4f8fa",overflow:"hidden",display:"flex",flexDirection:"column",padding:0}}>
  <header style={{flex:"0 0 auto",background:"linear-gradient(160deg,#0d2137 0%,#1a3a5c 60%,#1a7a6a 100%)",color:"#fff",padding:"max(14px, env(safe-area-inset-top)) 16px 12px",boxShadow:"0 6px 18px #102b4622"}}>
   <div style={{display:"flex",alignItems:"center",gap:13,maxWidth:620,margin:"0 auto"}}>
    <button type="button" aria-label="Kembali" onClick={()=>{if(bookingFlowStep>2)setBookingFlowStep(bookingFlowStep-1);else{setBookingDraft(null);setBookingFlowStep(1);}}} style={{width:46,height:46,flex:"0 0 46px",borderRadius:15,background:"rgba(255,255,255,.13)",border:"1.5px solid rgba(255,255,255,.3)",color:"#fff",fontSize:28,lineHeight:1,cursor:"pointer",display:"grid",placeItems:"center"}}>←</button>
    <div style={{minWidth:0,flex:1}}><div style={{fontSize:12,color:"rgba(255,255,255,.72)",fontWeight:600}}>Layanan Travel</div><div style={{fontSize:20,color:"#fff",fontWeight:900,lineHeight:1.15}}>Pesan Travel</div><div style={{fontSize:12,color:"rgba(255,255,255,.9)",fontWeight:700,marginTop:3}}>✅ RIDE Travel · {travelFlowSteps[bookingFlowStep-1]?.label}</div></div>
   </div>
   {renderTravelStepper(bookingFlowStep)}
  </header>
  <section style={{width:"100%",flex:"1 1 auto",minHeight:0,maxWidth:"none",maxHeight:"none",boxSizing:"border-box",overflowY:"auto",overflowX:"hidden",WebkitOverflowScrolling:"touch",background:"#fff",borderRadius:0,padding:"16px 18px max(22px, env(safe-area-inset-bottom))",boxShadow:"none"}}>
   <div style={{marginBottom:12}}><div style={{fontSize:11,fontWeight:900,color:"#168b78",letterSpacing:".6px"}}>PEMESANAN RIDE TRAVEL</div><h2 style={{fontSize:20,fontWeight:900,margin:"4px 0",color:"#172c3a"}}>{travelFlowSteps[bookingFlowStep-1]?.label}</h2></div>
   {bookingFlowStep===2&&<>
   <section style={{...card,marginTop:14,marginBottom:12,padding:14}}>
    <div style={{fontWeight:900,fontSize:15}}>{bookingDraft.item.provider_name}</div>
    <div style={{fontSize:12,color:"#718394",marginTop:3}}>Driver: {selectedFlowDriver?.name||"Driver pilihan"} · {selectedFlowDriver?.vehicle_brand||bookingDraft.item.selected_vehicle_brand||"Kendaraan"} {selectedFlowDriver?.vehicle_model||bookingDraft.item.selected_vehicle_model||""} · Plat {selectedFlowDriver?.plate_number||bookingDraft.item.selected_vehicle_plate||"—"}</div>
    <div style={{fontWeight:800,fontSize:15,marginTop:12}}>{bookingDraft.item.origin} → {bookingDraft.item.destination}</div>
    {bookingDraft.item.category==="charter"?<div style={{fontSize:13,color:"#718394",marginTop:7}}>◷ {new Date(bookingDraft.requestedDepartureAt).toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"})} · {travelTime}</div>:bookingDraft.item.departure_at&&<div style={{fontSize:13,color:"#718394",marginTop:7}}>◷ {new Date(bookingDraft.item.departure_at).toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"})} · {new Date(bookingDraft.item.departure_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false})}</div>}
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,marginTop:14}}>
     <div><b style={{fontSize:13}}>Jumlah Penumpang</b><div style={{fontSize:11,color:"#718394",marginTop:3}}>Pilih jumlah kursi yang dipesan</div></div>
     <div style={{display:"flex",alignItems:"center",gap:12}}>
      <button type="button" aria-label="Kurangi penumpang" disabled={bookingDraft.quantity<=1} onClick={()=>setBookingDraft((prev:any)=>({...prev,quantity:Math.max(1,Number(prev.quantity||1)-1)}))} style={{width:34,height:34,border:"1px solid #dbe6eb",borderRadius:10,background:"#f6fafb",color:"#163247",fontSize:20,fontWeight:800}}>−</button>
      <b style={{fontSize:16,minWidth:18,textAlign:"center"}}>{bookingDraft.quantity}</b>
      <button type="button" aria-label="Tambah penumpang" disabled={bookingDraft.quantity>=Math.max(1,Math.min(20,Number(bookingDraft.item.available_seats??bookingDraft.item.seats??20)||1))} onClick={()=>setBookingDraft((prev:any)=>({...prev,quantity:Math.min(Math.max(1,Math.min(20,Number(prev.item.available_seats??prev.item.seats??20)||1)),Number(prev.quantity||1)+1)}))} style={{width:34,height:34,border:0,borderRadius:10,background:"#168b78",color:"#fff",fontSize:20,fontWeight:800}}>+</button>
     </div>
    </div>
    <div style={{fontSize:12,color:"#718394",marginTop:9}}>Total harga: <b style={{fontSize:16,color:"#b95d19"}}>{money(Number(bookingDraft.item.price)*bookingDraft.quantity)}</b></div>
   </section>
   <section style={{...card,padding:14,marginBottom:12}}><b style={{fontSize:13}}>🚘 Foto Kendaraan</b>{(selectedFlowDriver?.vehicle_photo_url||bookingDraft.item.selected_vehicle_photo_url)?<img src={selectedFlowDriver?.vehicle_photo_url||bookingDraft.item.selected_vehicle_photo_url} alt={"Foto kendaraan "+(selectedFlowDriver?.vehicle_brand||bookingDraft.item.selected_vehicle_brand||"mitra")} style={{display:"block",width:"100%",maxHeight:220,objectFit:"contain",marginTop:9,borderRadius:12,background:"#f6f8f9"}}/>:<div style={{fontSize:12,color:"#718394",marginTop:8}}>Foto kendaraan belum tersedia.</div>}</section>
   <h3 style={{fontSize:15,fontWeight:900,margin:"16px 0 9px"}}>Titik Jemput & Antar</h3>
   <button type="button" onClick={()=>setBookingMapTarget("pickup")} style={{display:"flex",alignItems:"center",gap:11,width:"100%",textAlign:"left",padding:13,border:"1px solid #e4edf2",borderRadius:13,background:"#f8fbfc",marginBottom:9,color:"#163247"}}>
    <span style={{width:38,height:38,borderRadius:12,background:"#e2f7ef",display:"grid",placeItems:"center",fontSize:19}}>📍</span><span style={{flex:1,minWidth:0}}><b style={{display:"block",fontSize:13}}>Jemput di {bookingDraft.item.origin}</b><span style={{display:"block",fontSize:12,color:draftPickup?"#36566a":"#9aa6af",marginTop:3,overflowWrap:"anywhere"}}>{draftPickup?.address||"Belum dipilih · Tap untuk pilih di peta"}</span></span><b style={{color:"#78909c"}}>›</b>
   </button>
   <button type="button" onClick={()=>setBookingMapTarget("destination")} style={{display:"flex",alignItems:"center",gap:11,width:"100%",textAlign:"left",padding:13,border:"1px solid #e4edf2",borderRadius:13,background:"#f8fbfc",marginBottom:12,color:"#163247"}}>
    <span style={{width:38,height:38,borderRadius:12,background:"#fff4d9",display:"grid",placeItems:"center",fontSize:19}}>🧭</span><span style={{flex:1,minWidth:0}}><b style={{display:"block",fontSize:13}}>Antar ke {bookingDraft.item.destination}</b><span style={{display:"block",fontSize:12,color:draftDestination?"#36566a":"#9aa6af",marginTop:3,overflowWrap:"anywhere"}}>{draftDestination?.address||"Belum dipilih · Tap untuk pilih di peta"}</span></span><b style={{color:"#78909c"}}>›</b>
   </button>
   {draftPickup&&draftDestination&&<div style={{marginBottom:12}}><TravelRouteMap pickup={draftPickup} destination={draftDestination} height={220}/></div>}
   <div style={{display:"flex",gap:8,justifyContent:"flex-end",flexWrap:"wrap"}}>
    <button type="button" onClick={()=>{setBookingDraft(null);setPaymentProof(null);setBookingFlowStep(1);}} style={{...btn,background:"#e8f1f3",color:"#315366",boxShadow:"none"}}>Batal</button>
    <button type="button" disabled={!draftPickup||!draftDestination||bookingSubmitting} onClick={()=>setBookingFlowStep(3)} style={{...btn,opacity:!draftPickup||!draftDestination||bookingSubmitting?.55:1,cursor:"pointer"}}>Lanjut ke Konfirmasi →</button>
   </div></>}
   {bookingFlowStep===3&&<section style={{...card,padding:16,borderRadius:20,marginTop:14}}>
    <div style={{fontSize:11,fontWeight:900,color:"#168b78",letterSpacing:".6px"}}>LANGKAH 3 · KONFIRMASI</div><h2 style={{fontSize:21,fontWeight:900,color:"#173247",margin:"5px 0 13px"}}>Periksa Pesanan Anda</h2>
    <div style={{padding:13,borderRadius:13,background:"#f4f8fa",border:"1px solid #e2ebef"}}><div style={{fontSize:11,color:"#738592",fontWeight:800}}>RUTE & JADWAL</div><div style={{fontSize:16,fontWeight:900,color:"#173247",marginTop:5}}>{bookingDraft.item.origin} → {bookingDraft.item.destination}</div><div style={{fontSize:12,color:"#617789",marginTop:6}}>{bookingDraft.item.category==="charter"?new Date(bookingDraft.requestedDepartureAt).toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"})+" · "+travelTime:bookingDraft.item.departure_at?new Date(bookingDraft.item.departure_at).toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"})+" · "+new Date(bookingDraft.item.departure_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false}):"Jadwal sesuai layanan"}</div></div>
    <div style={{display:"flex",alignItems:"center",gap:10,padding:"13px 0",borderBottom:"1px solid #edf2f4"}}>{selectedFlowDriverPhoto?<img src={selectedFlowDriverPhoto} alt={"Foto mitra "+(selectedFlowDriver?.name||bookingDraft.item.provider_name||"RIDE Travel")} onClick={()=>setPreviewImage({src:selectedFlowDriverPhoto,alt:"Foto mitra "+(selectedFlowDriver?.name||bookingDraft.item.provider_name||"RIDE Travel")})} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setPreviewImage({src:selectedFlowDriverPhoto,alt:"Foto mitra "+(selectedFlowDriver?.name||bookingDraft.item.provider_name||"RIDE Travel")});}}} style={{width:50,height:50,borderRadius:"50%",objectFit:"cover",cursor:"zoom-in",border:"1px solid #e4edf2"}}/>:<div style={{width:50,height:50,borderRadius:"50%",background:"#edf3f5",display:"grid",placeItems:"center"}}>👤</div>}<div style={{minWidth:0,flex:1}}><b style={{fontSize:13}}>{selectedFlowDriver?.name||"Driver"}</b><div style={{fontSize:11,color:"#718394",marginTop:3}}>{selectedFlowDriver?.vehicle_brand||"Kendaraan"} {selectedFlowDriver?.vehicle_model||""} · Plat {selectedFlowDriver?.plate_number||"—"}</div></div>{selectedFlowVehiclePhoto&&<img src={selectedFlowVehiclePhoto} alt={"Foto kendaraan "+(selectedFlowDriver?.vehicle_brand||bookingDraft.item.selected_vehicle_brand||"mitra")} onClick={()=>setPreviewImage({src:selectedFlowVehiclePhoto,alt:"Foto kendaraan "+(selectedFlowDriver?.vehicle_brand||bookingDraft.item.selected_vehicle_brand||"mitra")+" "+(selectedFlowDriver?.vehicle_model||bookingDraft.item.selected_vehicle_model||"")+" · Plat "+(selectedFlowDriver?.plate_number||bookingDraft.item.selected_vehicle_plate||"—")})} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setPreviewImage({src:selectedFlowVehiclePhoto,alt:"Foto kendaraan "+(selectedFlowDriver?.vehicle_brand||bookingDraft.item.selected_vehicle_brand||"mitra")+" "+(selectedFlowDriver?.vehicle_model||bookingDraft.item.selected_vehicle_model||"")+" · Plat "+(selectedFlowDriver?.plate_number||bookingDraft.item.selected_vehicle_plate||"—")});}}} style={{width:70,height:52,objectFit:"cover",borderRadius:8,cursor:"zoom-in",border:"1px solid #e4edf2"}}/>}</div>
    <div style={{padding:"12px 0",borderBottom:"1px solid #edf2f4"}}><div style={{fontSize:11,color:"#738592",fontWeight:800}}>LOKASI PERJALANAN</div><div style={{fontSize:12,fontWeight:800,color:"#176b5e",marginTop:7}}>📍 TITIK JEMPUT</div><div style={{fontSize:13,color:"#173247"}}>{draftPickup?.address||"—"}</div><div style={{fontSize:12,fontWeight:800,color:"#a85b28",marginTop:9}}>🏁 TITIK ANTAR</div><div style={{fontSize:13,color:"#173247"}}>{draftDestination?.address||"—"}</div></div>
    <div style={{display:"flex",justifyContent:"space-between",gap:10,paddingTop:13}}><span style={{fontSize:13,color:"#607487"}}>{bookingDraft.quantity} penumpang</span><b style={{fontSize:19,color:"#b95d19"}}>{money(Number(bookingDraft.item.price)*bookingDraft.quantity)}</b></div>
    <button type="button" onClick={()=>setBookingFlowStep(4)} style={{...btn,width:"100%",padding:14,marginTop:15}}>Lanjut ke Pembayaran →</button>
   </section>}
   {bookingFlowStep===4&&<section style={{...card,padding:15,marginTop:14}}>
    <div style={{fontSize:12,fontWeight:900,color:"#718394",letterSpacing:".5px"}}>METODE PEMBAYARAN</div>
    <div style={{display:"flex",alignItems:"center",gap:12,padding:13,border:"2px solid #168b78",borderRadius:14,background:"#effaf6",marginTop:10}}>
     <span style={{width:42,height:42,display:"grid",placeItems:"center",borderRadius:12,background:"#d9f3e9",fontSize:22}}>🏦</span>
     <div style={{flex:1}}><b style={{fontSize:14,color:"#163247"}}>Transfer Bank BNI</b><div style={{fontSize:12,color:"#607487",marginTop:3}}>Atas nama {paymentInstructions.bankHolder||"PT. ALVI UTAMA KARYA"}</div></div>
     <span style={{fontSize:19,color:"#168b78"}}>●</span>
    </div>
    <div style={{marginTop:12,padding:13,borderRadius:12,background:"#f7fafb",border:"1px solid #e1eaee"}}>
     <div style={{fontSize:11,color:"#718394",fontWeight:800}}>NOMOR REKENING BNI</div>
     <div style={{fontSize:23,fontWeight:900,letterSpacing:1,color:"#163247",marginTop:4}}>{paymentInstructions.bankAccount||"1788471839"}</div>
     <div style={{fontSize:13,color:"#526b7a",marginTop:4}}>{paymentInstructions.bankHolder||"PT. ALVI UTAMA KARYA"}</div>
     <button type="button" onClick={()=>{try{void navigator.clipboard?.writeText(paymentInstructions.bankAccount||"1788471839");setNotice("Nomor rekening BNI disalin.");}catch{setNotice("Nomor rekening: 1788471839");}}} style={{marginTop:9,padding:"8px 12px",border:0,borderRadius:9,background:"#e4f1ed",color:"#176b5e",fontWeight:800}}>Salin nomor rekening</button>
    </div>
    <label style={{display:"block",marginTop:12,padding:12,border:"1px dashed #8ab7ad",borderRadius:12,background:"#f6fbf9",fontSize:13,fontWeight:800,color:"#244d4c"}}>UPLOAD FOTO BUKTI PEMBAYARAN <span style={{color:"#d34b43"}}>*</span>
     <input type="file" accept="image/*" required style={{display:"block",width:"100%",marginTop:8,fontSize:12,fontWeight:500}} onChange={e=>setPaymentProof(e.target.files?.[0]||null)}/>
     <span style={{display:"block",fontSize:11,fontWeight:500,color:"#718394",marginTop:5}}>{paymentProof?("File dipilih: "+paymentProof.name):"Pilih foto atau screenshot bukti transfer BNI."}</span>
    </label>
    {paymentError&&<div role="alert" style={{marginTop:12,padding:12,border:"1px solid #efc8bd",borderRadius:12,background:"#fff4f0",color:"#a33b2c",fontSize:12,fontWeight:700,lineHeight:1.55}}>{paymentError}</div>}
    <div style={{fontSize:12,color:"#718394",marginTop:10}}>Pastikan transfer sesuai total pembayaran. Pesanan dan bukti transfer akan dikirim bersamaan untuk diverifikasi admin. E-tiket tersedia setelah pembayaran dikonfirmasi.</div>
    <div style={{display:"flex",gap:8,justifyContent:"flex-end",flexWrap:"wrap",marginTop:15}}>
     <button type="button" onClick={()=>setBookingFlowStep(3)} style={{...btn,background:"#e8f1f3",color:"#315366",boxShadow:"none"}}>Kembali</button>
     <button type="button" disabled={bookingSubmitting||!paymentProof} onClick={()=>void submitBooking({...bookingDraft,paymentMethod:"transfer"},draftPickup,draftDestination,paymentProof)} style={{...btn,opacity:bookingSubmitting||!paymentProof?.55:1,cursor:bookingSubmitting?"wait":"pointer"}}>{bookingSubmitting?"Mengirim pesanan & bukti...":paymentCreatedBookingId?"Ulangi Unggah Bukti Transfer":"Konfirmasi Pesanan & Pembayaran"}</button>
    </div>
   </section>}
  </section>
 </div>}
 {bookingMapTarget&&bookingDraft&&<TravelMapPicker key={bookingMapTarget} label={bookingMapTarget==="pickup"?"Pilih Titik Jemput Penumpang":"Pilih Titik Antar Penumpang"} focusQuery={bookingMapTarget==="pickup"?bookingDraft.item.origin:bookingDraft.item.destination} initialPoint={bookingMapTarget==="pickup"?draftPickup:draftDestination} otherPoint={bookingMapTarget==="pickup"?draftDestination:draftPickup} onConfirm={point=>{if(bookingMapTarget==="pickup")setDraftPickup(point);else setDraftDestination(point);setBookingMapTarget(null);}} onCancel={()=>setBookingMapTarget(null)}/>}
 {passengerMapBooking&&<div role="presentation" onClick={()=>setPassengerMapBooking(null)} style={{position:"fixed",inset:0,zIndex:22000,background:"rgba(5,15,25,.68)",display:"flex",alignItems:"center",justifyContent:"center",padding:12}}>
  <section role="dialog" aria-modal="true" aria-label="Peta titik jemput dan antar penumpang" onClick={e=>e.stopPropagation()} style={{width:"100%",maxWidth:620,maxHeight:"92dvh",overflowY:"auto",background:"#fff",borderRadius:20,padding:16,boxShadow:"0 18px 55px #071b2d55",boxSizing:"border-box"}}>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,marginBottom:12}}>
    <div><h3 style={{margin:0,fontSize:18,fontWeight:900,color:"#163247"}}>Lokasi {passengerMapBooking.customer_name||"Penumpang"}</h3><p style={{margin:"4px 0 0",fontSize:12,color:"#718394"}}>Peta dan navigasi khusus untuk pesanan ini.</p></div>
    <button type="button" onClick={()=>setPassengerMapBooking(null)} aria-label="Tutup peta penumpang" style={{border:0,borderRadius:10,width:38,height:38,background:"#edf3f5",color:"#315366",fontSize:22,fontWeight:700,cursor:"pointer"}}>×</button>
   </div>
   {passengerMapBooking?.payment_status==="paid"&&(passengerMapPickup||passengerMapDestination)?<TravelRouteMap pickup={passengerMapPickup} destination={passengerMapDestination} bookingId={Number(passengerMapBooking.id)} height={270}/>:<div style={{padding:18,borderRadius:13,background:"#eef1f3",color:"#77848c",fontSize:13,textAlign:"center"}}>Peta titik jemput dan antar aktif setelah pembayaran penumpang diverifikasi admin.</div>}
   {!passengerMapPickup&&!passengerMapDestination&&<div style={{padding:18,borderRadius:13,background:"#f5f8fa",color:"#718394",fontSize:13,textAlign:"center"}}>Koordinat titik jemput dan titik antar belum tersedia untuk pesanan ini.</div>}
   <div style={{display:"grid",gap:10,marginTop:13}}>
    <div style={{display:"flex",gap:10,alignItems:"flex-start",padding:11,borderRadius:12,background:"#eff8f5",border:"1px solid #d8ebe3"}}>
     <span style={{width:28,height:28,flexShrink:0,borderRadius:"50%",background:"#168b78",color:"#fff",display:"grid",placeItems:"center",fontSize:12,fontWeight:900}}>J</span>
     <div style={{minWidth:0}}><div style={{fontSize:11,fontWeight:900,color:"#176b5e"}}>TITIK JEMPUT</div><div style={{fontSize:13,color:"#315366",marginTop:3,overflowWrap:"anywhere"}}>{passengerPickupAddress||"Alamat titik jemput belum tersedia."}</div></div>
    </div>
    <div style={{display:"flex",gap:10,alignItems:"flex-start",padding:11,borderRadius:12,background:"#fff7e9",border:"1px solid #f1e1c6"}}>
     <span style={{width:28,height:28,flexShrink:0,borderRadius:"50%",background:"#b76b30",color:"#fff",display:"grid",placeItems:"center",fontSize:12,fontWeight:900}}>A</span>
     <div style={{minWidth:0}}><div style={{fontSize:11,fontWeight:900,color:"#986026"}}>TITIK ANTAR</div><div style={{fontSize:13,color:"#574638",marginTop:3,overflowWrap:"anywhere"}}>{passengerDestinationAddress||"Alamat titik antar belum tersedia."}</div></div>
    </div>
   </div>
   <div style={{display:"flex",gap:8,marginTop:14,flexWrap:"wrap"}}>
    {passengerPickupNavigationUrl&&<a href={passengerPickupNavigationUrl} target="_blank" rel="noopener noreferrer" style={{flex:1,minWidth:135,textAlign:"center",textDecoration:"none",padding:"11px 12px",borderRadius:12,background:"#168b78",color:"#fff",fontSize:12,fontWeight:900}}>Navigasi ke titik jemput ↗</a>}
    {passengerDestinationNavigationUrl&&<a href={passengerDestinationNavigationUrl} target="_blank" rel="noopener noreferrer" style={{flex:1,minWidth:135,textAlign:"center",textDecoration:"none",padding:"11px 12px",borderRadius:12,background:"#a85b28",color:"#fff",fontSize:12,fontWeight:900}}>Navigasi ke titik antar ↗</a>}
   </div>
  </section>
 </div>}
 {previewImage&&<div role="presentation" onClick={()=>setPreviewImage(null)} style={{position:"fixed",inset:0,zIndex:20000,background:"rgba(5,15,25,.88)",display:"flex",alignItems:"center",justifyContent:"center",padding:18}}><button type="button" onClick={()=>setPreviewImage(null)} aria-label="Tutup foto" style={{position:"absolute",top:"calc(18px + env(safe-area-inset-top))",right:18,border:0,borderRadius:24,width:42,height:42,background:"rgba(255,255,255,.18)",color:"#fff",fontSize:26,cursor:"pointer"}}>×</button><div onClick={e=>e.stopPropagation()} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:10,maxWidth:"100%",maxHeight:"100%"}}><img src={previewImage.src} alt={previewImage.alt} style={{display:"block",maxWidth:"100%",maxHeight:"78dvh",objectFit:"contain",borderRadius:14,boxShadow:"0 16px 48px #0008"}}/><div style={{color:"#fff",fontSize:13,fontWeight:700,textAlign:"center"}}>{previewImage.alt}</div></div></div>}{regionTarget&&<div style={{position:"fixed",inset:0,zIndex:10000,background:"rgba(10,27,43,.55)",display:"flex",alignItems:"flex-end",justifyContent:"center",padding:12}}><section style={{width:"100%",maxWidth:560,maxHeight:"82dvh",overflow:"hidden",background:"#fff",borderRadius:22,padding:18,boxShadow:"0 18px 55px #102b4640",display:"flex",flexDirection:"column"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}><div><b style={{fontSize:17,color:"#163247"}}>{regionTarget==="origin"?"Pilih Kota Asal":"Pilih Kota Tujuan"}</b><div style={{fontSize:11,color:"#718394",marginTop:3}}>{regionLevel==="province"?"Langkah 1 · Pilih provinsi":"Langkah 2 · Pilih kabupaten/kota"}</div></div><button type="button" onClick={()=>setRegionTarget(null)} style={{...btn,padding:"8px 12px",background:"#eaf2f4",color:"#315366",boxShadow:"none"}}>Tutup</button></div>{regionLevel==="regency"&&<button type="button" onClick={()=>{setRegionLevel("province");setRegionProvince(null);setRegionSearch("");}} style={{...btn,alignSelf:"flex-start",padding:"7px 12px",marginBottom:10,background:"#eaf2f4",color:"#315366",boxShadow:"none"}}>← Ganti provinsi: {regionProvince?.name}</button>}<input value={regionSearch} onChange={e=>setRegionSearch(e.target.value)} placeholder={regionLevel==="province"?"Cari provinsi...":"Cari kabupaten/kota..."} style={{...input,marginBottom:10}}/>{regionLoading?<div style={{padding:25,textAlign:"center",color:"#718394"}}>Memuat daftar wilayah...</div>:<div style={{overflowY:"auto",overscrollBehavior:"contain"}}>{(regionLevel==="province"?regionProvinces:regionRegencies).filter((x:any)=>String(x.name||"").toLowerCase().includes(regionSearch.toLowerCase())).map((x:any)=><button type="button" key={x.id} onClick={async()=>{if(regionLevel==="province"){setRegionProvince(x);setRegionLevel("regency");setRegionSearch("");setRegionLoading(true);try{const r=await fetch("https://www.emsifa.com/api-wilayah-indonesia/v2/regencies/"+x.id+".json");const d=await r.json();setRegionRegencies(d.data??[]);}catch{setNotice("Daftar kabupaten/kota gagal dimuat.");}finally{setRegionLoading(false);}}else{if(travelPartner){setForm((prev:any)=>({...prev,[regionTarget]:x.name+", "+regionProvince.name}));}else if(regionTarget==="origin"){setSearchOrigin(x.name+", "+regionProvince.name);setSearched(false);setFilteredItems([]);}else if(regionTarget==="destination"){setSearchDestination(x.name+", "+regionProvince.name);setSearched(false);setFilteredItems([]);}setRegionTarget(null);}}} style={{display:"block",width:"100%",textAlign:"left",padding:"13px 10px",border:0,borderBottom:"1px solid #edf2f4",background:"#fff",fontSize:14,color:"#243e52",fontWeight:600}}>{x.name}</button>)}{(regionLevel==="province"?regionProvinces:regionRegencies).filter((x:any)=>String(x.name||"").toLowerCase().includes(regionSearch.toLowerCase())).length===0&&<div style={{padding:18,textAlign:"center",color:"#8797a5"}}>Wilayah tidak ditemukan.</div>}</div>}</section></div>}<header style={{background:"linear-gradient(160deg,#0d2137 0%,#1a3a5c 60%,#1a7a6a 100%)",color:"#fff",padding:!partnerOnly?"max(14px, env(safe-area-inset-top)) 16px 12px":"52px 24px 22px",position:"relative",overflow:"hidden"}}>
{!partnerOnly?<div style={{display:"flex",alignItems:"center",gap:14,maxWidth:880,margin:"0 auto"}}>
<button type="button" onClick={()=>go("/dashboard/pengguna")} aria-label="Kembali ke Dashboard Pengguna" style={{width:46,height:46,flex:"0 0 46px",borderRadius:15,background:"rgba(255,255,255,.13)",border:"1.5px solid rgba(255,255,255,.3)",color:"#fff",fontSize:30,lineHeight:1,cursor:"pointer",display:"grid",placeItems:"center",backdropFilter:"blur(5px)"}}>←</button>
<div style={{minWidth:0}}>
<div style={{color:"rgba(255,255,255,.72)",fontSize:13,fontWeight:600}}>{rentalOnly?"Layanan Rental":"Layanan Travel"}</div>
<div style={{color:"#fff",fontSize:19,fontWeight:900,lineHeight:1.15}}>{rentalOnly?"Pesan Rental":"Pesan Travel"}</div>
<div style={{color:"rgba(255,255,255,.9)",fontSize:13,fontWeight:700,marginTop:3}}>✅ {rentalOnly?"RIDE Rental":"RIDE Travel"}</div>
</div>
</div>:<div style={{display:"flex",alignItems:"center",gap:14,maxWidth:880,margin:"0 auto"}}>
<div style={{width:58,height:58,borderRadius:17,background:"#f4fbf8",border:"3px solid #d8eee8",display:"flex",alignItems:"center",justifyContent:"center",color:"#153b50",fontSize:34,fontWeight:900,flexShrink:0,overflow:"hidden"}}>{mitraProfile?.profilePhotoPath?<img src={mitraProfile.profilePhotoPath} alt="Foto mitra Travel" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:(mitraProfile?.name||"M").charAt(0).toUpperCase()}</div>
<div style={{flex:1,minWidth:0}}>
<div style={{color:"rgba(255,255,255,.65)",fontSize:13,fontWeight:500}}>{partnerOnly?"Dashboard Mitra":"Dashboard Pengguna"}</div>
<div style={{color:"#fff",fontSize:19,fontWeight:800,lineHeight:1.25}}>{partnerOnly?(mitraProfile?.name||"Mitra RIDE"):(customerHeaderName||"Pengguna RIDE")}</div>
<div style={{color:"rgba(255,255,255,.78)",fontSize:14,marginTop:3}}>{partnerOnly?"🚌 Mitra Travel":"🧭 Layanan Travel"}</div>
</div>
<div style={{width:48,height:48,borderRadius:15,background:"rgba(255,255,255,.12)",border:"1.5px solid rgba(255,255,255,.25)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0}}>🔔</div>
</div>}
{!partnerOnly&&!rentalOnly&&renderTravelStepper(1)}
</header>
{!partnerOnly&&rentalOnly&&<ServiceExperienceBanner service="rental" fullBleed={false} />}
{!partnerOnly&&!rentalOnly&&<section aria-label="Promosi RIDE Travel" style={{height:158,position:"relative",overflow:"hidden",backgroundImage:"url('/ride-travel-hero.svg')",backgroundSize:"auto 100%",backgroundPosition:"right center",backgroundRepeat:"no-repeat",borderRadius:"0 0 24px 24px",backgroundColor:"#0c6078"}}>
<div style={{position:"absolute",inset:0,background:"linear-gradient(90deg,rgba(4,42,59,.9) 0%,rgba(4,42,59,.78) 44%,rgba(4,42,59,.08) 100%)"}}/>
<div style={{position:"relative",zIndex:1,height:"100%",display:"flex",alignItems:"center",padding:"12px 18px",boxSizing:"border-box"}}>
<div style={{maxWidth:390}}>
<div style={{fontSize:"clamp(22px,5.5vw,32px)",fontWeight:900,fontStyle:"italic",lineHeight:1.02,color:"#fff",letterSpacing:"-.8px"}}>Pesan Travel</div>
<div style={{fontSize:"clamp(23px,5.8vw,34px)",fontWeight:900,fontStyle:"italic",lineHeight:1.08,color:"#ffd32a",letterSpacing:"-.8px"}}>Mudah & Aman</div>
<p style={{fontSize:12,fontWeight:600,lineHeight:1.4,color:"#f3fbff",margin:"9px 0 0",maxWidth:310}}>Perjalanan antarkota jadi lebih nyaman, tepat waktu, dan terpercaya.</p>
</div>
</div>
</section>}
<main style={{maxWidth:880,margin:"0 auto",padding:!partnerOnly&&!rentalOnly?"0 14px 28px":travelPartner&&tab==="chat"?"16px 4px 96px":(travelPartner||(rentalOnly&&partnerOnly))?"16px 16px 96px":"16px 16px 0",position:"relative"}}>{!travelPartner&&!(rentalOnly&&partnerOnly)&&<nav style={{display:"flex",gap:8,margin:!partnerOnly&&!rentalOnly?"-18px 0 14px":"12px 0 18px",padding:6,background:"#ffffffed",border:"1px solid #e4edf2",borderRadius:19,boxShadow:"0 12px 28px #102b461a",flexWrap:"nowrap",position:"relative",zIndex:3,backdropFilter:"blur(12px)"}}>{(partnerOnly?[["provider",rentalOnly?"Kelola Rental":"Kelola Travel"]]:rentalOnly?[["rental","Rental"]]:[["schedule","Jadwal Tetap"],["charter","Carter"]]).map(([v,l])=><button type="button" key={v} onClick={()=>setTab(v)} style={{...btn,flex:1,minWidth:0,minHeight:50,borderRadius:15,display:"flex",alignItems:"center",justifyContent:"center",gap:7,padding:"8px 7px",fontSize:14,background:tab===v?"linear-gradient(135deg,#168b78,#116b62)":"transparent",color:tab===v?"#fff":"#506777",boxShadow:tab===v?"0 6px 14px #14796c26":"none",border:tab===v?"0":"1px solid transparent"}}>{!partnerOnly&&!rentalOnly&&<span style={{fontSize:19,lineHeight:1}}>{v==="schedule"?"▦":"🚘"}</span>}{l}</button>)}</nav>}{notice&&<div style={{...card,color:"#1a6658"}}>{notice}<button onClick={()=>setNotice("")} style={{float:"right"}}>×</button></div>}
 {(rentalOnly?tab==="rental":["schedule","charter"].includes(tab))&&<>{!rentalOnly&&<section style={{...card,padding:16,borderRadius:22,marginBottom:14,boxShadow:"0 10px 24px #102b4610"}}>
<div style={{fontSize:11,fontWeight:900,color:"#168b78",letterSpacing:".7px",marginBottom:5}}>TEMUKAN PERJALANAN</div>
<h2 style={{fontSize:22,fontWeight:900,color:"#14334a",margin:"0 0 13px",letterSpacing:"-.5px"}}>Mau pergi ke mana?</h2>
<label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466",marginBottom:9}}>Kota asal
<button type="button" onClick={async()=>{setRegionTarget("origin");setRegionLevel("province");setRegionProvince(null);setRegionRegencies([]);setRegionSearch("");setRegionLoading(true);try{if(!regionProvinces.length){const r=await fetch("https://www.emsifa.com/api-wilayah-indonesia/v2/provinces.json");const d=await r.json();if(!Array.isArray(d.data))throw new Error("Invalid province data");setRegionProvinces(d.data);}}catch{setNotice("Daftar provinsi gagal dimuat. Coba kembali.");setRegionTarget(null);}finally{setRegionLoading(false);}}} style={{...input,display:"flex",alignItems:"center",gap:12,textAlign:"left",background:"#f7fbfc",cursor:"pointer",color:searchOrigin?"#163247":"#8797a5",height:48,marginTop:6,marginBottom:0,borderRadius:14,padding:"9px 12px",fontSize:13}}>
<span style={{fontSize:20,color:"#15945f"}}>📍</span><span style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{searchOrigin||"Pilih provinsi lalu kabupaten/kota"}</span><span style={{fontSize:24,color:"#315366",fontWeight:400}}>›</span>
</button></label>
<label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466",marginBottom:9}}>Kota tujuan
<button type="button" onClick={async()=>{setRegionTarget("destination");setRegionLevel("province");setRegionProvince(null);setRegionRegencies([]);setRegionSearch("");setRegionLoading(true);try{if(!regionProvinces.length){const r=await fetch("https://www.emsifa.com/api-wilayah-indonesia/v2/provinces.json");const d=await r.json();if(!Array.isArray(d.data))throw new Error("Invalid province data");setRegionProvinces(d.data);}}catch{setNotice("Daftar provinsi gagal dimuat. Coba kembali.");setRegionTarget(null);}finally{setRegionLoading(false);}}} style={{...input,display:"flex",alignItems:"center",gap:12,textAlign:"left",background:"#f7fbfc",cursor:"pointer",color:searchDestination?"#163247":"#8797a5",height:48,marginTop:6,marginBottom:0,borderRadius:14,padding:"9px 12px",fontSize:13}}>
<span style={{fontSize:20,color:"#15945f"}}>📍</span><span style={{flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{searchDestination||"Pilih provinsi lalu kabupaten/kota"}</span><span style={{fontSize:24,color:"#315366",fontWeight:400}}>›</span>
</button></label>
<label style={{display:"block",fontSize:13,fontWeight:800,color:"#415466"}}>Tanggal keberangkatan
<input type="date" min={tab==="charter"?charterLocalToday:today} value={activeSearchDate} onChange={e=>{setActiveSearchDate(e.target.value);setSearched(false);setFilteredItems([]);}} style={{...input,marginTop:6,marginBottom:8,height:48,borderRadius:14,padding:"9px 12px",fontSize:14,fontWeight:800}}/></label>
{tab==="charter"&&<label style={{display:"block",fontSize:13,fontWeight:800,color:"#415466"}}>Jam keberangkatan yang diinginkan
<input type="time" min={activeSearchDate===charterLocalToday?new Date().toTimeString().slice(0,5):undefined} value={travelTime} onChange={e=>{setTravelTime(e.target.value);setSearched(false);setFilteredItems([]);}} style={{...input,marginTop:6,marginBottom:8,height:48,borderRadius:14,padding:"9px 12px",fontSize:14,fontWeight:800}}/></label>}
<div style={{display:"flex",gap:8,marginBottom:13}}>{[{label:"Hari Ini",value:tab==="charter"?charterLocalToday:today},{label:"Besok",value:tab==="charter"?new Date(Date.now()+86400000).toLocaleDateString("sv-SE"):tomorrow}].map(x=><button type="button" key={x.label} onClick={()=>{setActiveSearchDate(x.value);setSearched(false);setFilteredItems([]);}} style={{...btn,background:activeSearchDate===x.value?"linear-gradient(135deg,#168b78,#116b62)":"#e8f1f3",color:activeSearchDate===x.value?"#fff":"#315366",boxShadow:"none",padding:"8px 15px",fontSize:12,borderRadius:22}}>{x.label}</button>)}</div>
<button type="button" disabled={loading} onClick={()=>{if(!searchOrigin.trim()||!searchDestination.trim()){setNotice("Silakan pilih kota asal dan kota tujuan terlebih dahulu.");return;}setFilteredItems(items.filter(x=>{
 const sameRoute=(x.origin||"").toLowerCase()===searchOrigin.trim().toLowerCase()&&(x.destination||"").toLowerCase()===searchDestination.trim().toLowerCase();
 if(!sameRoute)return false;
 if(x.category==="charter"){
  const sameDate=String((x as any).charter_date||"").slice(0,10)===activeSearchDate;
  const mode=String((x as any).charter_availability_mode||"24_hours");
  const withinHours=mode!=="specific_hours"||(travelTime>=String((x as any).charter_start_time||"").slice(0,5)&&travelTime<=String((x as any).charter_end_time||"").slice(0,5));
  const notPast=activeSearchDate!==charterLocalToday||travelTime>new Date().toTimeString().slice(0,5);
  return sameDate&&withinHours&&notPast;
 }
 return !x.departure_at||x.departure_at.slice(0,10)===activeSearchDate;
}));setSearched(true);setNotice("");}} style={{...btn,width:"100%",padding:"12px 14px",fontSize:14,borderRadius:15,background:"linear-gradient(105deg,#159661,#086c59)",display:"flex",alignItems:"center",justifyContent:"center",gap:9}}>
<span style={{fontSize:20}}>⌕</span>Cari Travel
</button>
</section>}{!rentalOnly&&!searched&&<section style={{...card,padding:14,borderRadius:20,marginBottom:14,background:"rgba(255,255,255,.78)"}}>
<h3 style={{margin:"0 0 9px",fontSize:16,fontWeight:900,color:"#173247"}}>Keunggulan <span style={{color:"#168b58"}}>RIDE Travel</span></h3>
<div style={{display:"grid",gridTemplateColumns:"repeat(4,minmax(0,1fr))",gap:8}}>
{[{icon:"🛡️",label:"Aman & Terpercaya"},{icon:"💺",label:"Nyaman & Bersih"},{icon:"◷",label:"Tepat Waktu"},{icon:"🎧",label:"CS Siap Membantu"}].map(x=><div key={x.label} style={{minWidth:0,minHeight:78,padding:"8px 4px",borderRadius:14,background:"#edf5f7",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:7,textAlign:"center"}}>
<span style={{fontSize:20,color:"#168b58",fontWeight:900}}>{x.icon}</span><span style={{fontSize:9,fontWeight:800,lineHeight:1.25,color:"#183247"}}>{x.label}</span>
</div>)}
</div>
</section>}{!rentalOnly&&searched&&<div style={{fontSize:15,color:"#607487",fontWeight:600,margin:"2px 0 14px"}}>{filteredItems.length} hasil ditemukan</div>}
{(rentalOnly?items:searched?filteredItems:[]).map(item=><section key={item.id} style={{...card,padding:12,borderRadius:20,marginBottom:12,boxShadow:"0 6px 18px rgba(16,43,70,.07)"}}>
 <div style={{display:"flex",alignItems:"flex-start",gap:9}}>
  <div style={{width:40,height:42,flex:"0 0 40px",display:"grid",placeItems:"center",fontSize:32,color:"#ba5c16"}}>📍</div>
  <div style={{minWidth:0,flex:1}}>
   <div style={{display:"inline-flex",alignItems:"center",background:"#fff1cf",color:"#96601d",fontSize:9,fontWeight:900,letterSpacing:".3px",padding:"4px 8px",borderRadius:7,textTransform:"uppercase"}}>{item.category==="schedule"?"JADWAL TETAP":item.category==="charter"?"CARTER":"RENTAL"}</div>
   <h3 style={{margin:"5px 0 3px",fontSize:16,fontWeight:900,letterSpacing:"-.2px",lineHeight:1.2,color:"#172c3a",display:"-webkit-box",WebkitLineClamp:2,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{item.origin?item.origin+" → "+item.destination:item.title}</h3>
   {item.category==="charter"
    ? <div style={{fontSize:11,color:"#687783",display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}><span>◷ {travelTime}</span><span>{new Date(String((item as any).charter_date)+"T00:00:00").toLocaleDateString("id-ID",{weekday:"short",day:"numeric",month:"short"})}</span><span>· {(item as any).charter_availability_mode==="specific_hours"?String((item as any).charter_start_time).slice(0,5)+"–"+String((item as any).charter_end_time).slice(0,5):"24 Jam"}</span></div>
    : item.departure_at&&<div style={{fontSize:11,color:"#687783",display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}><span>◷ {new Date(item.departure_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false})}</span><span>{new Date(item.departure_at).toLocaleDateString("id-ID",{weekday:"short",day:"numeric",month:"short"})}</span></div>}
  </div>
 </div>
 <div style={{height:1,background:"#edf0f1",margin:"10px 0 8px"}}/>
 <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:7,flexWrap:"nowrap"}}>
  <div style={{fontSize:11,color:"#687783",display:"flex",alignItems:"center",gap:5,minWidth:0}}>♙ <span>{item.category==="rental"?"Kendaraan tersedia":(item.available_seats??item.seats)+" kursi tersisa"}</span></div>
  <div style={{fontSize:18,fontWeight:900,color:"#b95d19",whiteSpace:"nowrap"}}>{money(Number(item.price))}<span style={{fontSize:10,fontWeight:500,color:"#687783"}}> /{item.category==="rental"?"hari":"kursi"}</span></div>
 </div>
 <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:7,marginTop:9,minWidth:0}}>
  <div style={{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:"1 1 0%"}}>
   {(item as any).drivers?.[0]?.photo_url||item.provider_profile_photo?<img src={(item as any).drivers?.[0]?.photo_url||item.provider_profile_photo!} alt={"Foto driver "+((item as any).drivers?.[0]?.name||item.provider_name)} onClick={()=>setPreviewImage({src:(item as any).drivers?.[0]?.photo_url||item.provider_profile_photo!,alt:"Foto driver "+((item as any).drivers?.[0]?.name||item.provider_name)})} style={{width:38,height:38,flex:"0 0 38px",borderRadius:"50%",objectFit:"cover",cursor:"zoom-in",border:"1px solid #e4edf2"}}/>:<div style={{width:38,height:38,flex:"0 0 38px",borderRadius:"50%",background:"#e8eff2",display:"grid",placeItems:"center",fontWeight:800,fontSize:13}}>👤</div>}
   {(item as any).drivers?.[0]?.vehicle_photo_url||item.selected_vehicle_photo_url?<img src={(item as any).drivers?.[0]?.vehicle_photo_url||item.selected_vehicle_photo_url!} alt={"Foto kendaraan "+((item as any).drivers?.[0]?.vehicle_brand||item.selected_vehicle_brand||"mitra")} onClick={()=>setPreviewImage({src:(item as any).drivers?.[0]?.vehicle_photo_url||item.selected_vehicle_photo_url!,alt:"Foto kendaraan "+((item as any).drivers?.[0]?.vehicle_brand||item.selected_vehicle_brand||"")+" "+((item as any).drivers?.[0]?.vehicle_model||item.selected_vehicle_model||"")+" · Plat nomor "+((item as any).drivers?.[0]?.plate_number||item.selected_vehicle_plate||"")})} style={{width:50,height:38,flex:"0 0 50px",borderRadius:8,objectFit:"cover",cursor:"zoom-in",border:"1px solid #e4edf2"}}/>:<div style={{width:50,height:38,flex:"0 0 50px",borderRadius:8,background:"#edf3f5",display:"grid",placeItems:"center",fontSize:20}}>🚐</div>}
   <div style={{minWidth:0,flex:1,fontSize:10,lineHeight:1.35,color:"#687783",overflow:"hidden"}}>
    <div style={{fontSize:11,color:"#354653",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>Driver: <b style={{color:"#172c3a"}}>{(item as any).drivers?.[0]?.name||item.provider_name}</b></div>
    <div style={{marginTop:2,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{(item as any).drivers?.[0]?.vehicle_brand||item.selected_vehicle_brand||"Kendaraan"} {(item as any).drivers?.[0]?.vehicle_model||item.selected_vehicle_model||""}{((item as any).drivers?.[0]?.plate_number||item.selected_vehicle_plate)?" · "+((item as any).drivers?.[0]?.plate_number||item.selected_vehicle_plate):""}</div>
    <div style={{fontSize:9,color:"#89949c",marginTop:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>Mitra: {item.provider_name}</div>
   </div>
  </div>
  <div style={{flex:"0 0 auto",textAlign:"right",fontSize:10,color:"#b95d19",minWidth:44}}>
   {Number(item.provider_rating_count)>0?<><div style={{fontSize:14,fontWeight:900}}>★ {Number(item.provider_rating||0).toFixed(1)}</div><div style={{color:"#687783",fontSize:9}}>({Number(item.provider_rating_count)})</div></>:<div style={{fontSize:9,color:"#89949c"}}>Belum ada rating</div>}
  </div>
 </div>
 <div style={{display:"flex",justifyContent:"flex-end",marginTop:8}}>
  <button onClick={()=>book(item)} style={{...btn,minWidth:88,padding:"8px 17px",fontSize:13,borderRadius:12}}>Pesan</button>
 </div>
 {item.category==="rental"&&Array.isArray((item as any).drivers)&&(item as any).drivers.length>0&&<div style={{marginTop:14,paddingTop:12,borderTop:"1px solid #edf2f4"}}><b style={{fontSize:13}}>Pilih driver</b>{(item as any).drivers.map((d:any)=><label key={d.id} style={{display:"flex",gap:10,alignItems:"center",padding:10,marginTop:8,border:"1px solid #e4edf2",borderRadius:13,background:selectedDrivers[item.id]===d.id?"#e8f6f2":"#fff"}}><input type="radio" name={"driver-"+item.id} checked={selectedDrivers[item.id]===d.id} onChange={()=>setSelectedDrivers({...selectedDrivers,[item.id]:d.id})}/>{d.photo_url?<img src={d.photo_url} alt={d.name} style={{width:54,height:54,objectFit:"cover",borderRadius:50}}/>:<div style={{width:54,height:54,borderRadius:50,background:"#e8eff2",display:"grid",placeItems:"center"}}>👤</div>}<span style={{fontSize:12,lineHeight:1.5}}><b>{d.name}</b><br/>{d.vehicle_brand} {d.vehicle_model} · {d.vehicle_color||"Warna tidak dicantumkan"}<br/><b>Plat: {d.plate_number}</b>{d.vehicle_photo_url&&<><br/><img src={d.vehicle_photo_url} alt="Foto kendaraan" style={{width:150,height:90,objectFit:"cover",borderRadius:9,marginTop:7}}/></>}</span></label>)}</div>}
</section>)}{rentalOnly&&!items.length&&<section style={card}>{loading?"Memuat...":"Belum ada layanan tersedia untuk kategori ini."}</section>}{!rentalOnly&&searched&&filteredItems.length===0&&<section style={card}>Tidak ada travel untuk rute dan tanggal tersebut.</section>}</>}
 {!partnerOnly&&tab==="mine"&&<>{bookingDetailId!==null&&mine.filter(b=>Number(b.id)===bookingDetailId).map(b=>{
 const pickup=pointFromBooking(b,"pickup"),destination=pointFromBooking(b,"destination");
 const passengerMapEnabled=b.payment_status==="paid"&&["pickup_started","pickup_arrived","picked_up","in_transit","awaiting_customer_confirmation"].includes(String(b.status||""));
 return <section key={"detail-"+b.id} style={{...card,padding:18}}>
  <button type="button" onClick={()=>{setBookingDetailId(null);setDetailMapTarget(null);}} style={{...btn,background:"#e8f1f3",color:"#315366",boxShadow:"none",padding:"8px 12px",marginBottom:14}}>← Kembali ke Pesanan</button>
  <h2 style={{fontSize:21,fontWeight:900,margin:"0 0 14px"}}>Detail Perjalanan</h2>
  <div style={{display:"flex",alignItems:"center",gap:10,padding:12,border:"1px solid #e6edf0",borderRadius:14,background:"#fbfdfe"}}>
   {b.provider_profile_photo?<img src={b.provider_profile_photo} alt={"Foto "+b.provider_name} style={{width:48,height:48,objectFit:"cover",borderRadius:"50%"}}/>:<div style={{width:48,height:48,borderRadius:"50%",background:"#e8eff2",display:"grid",placeItems:"center"}}>👤</div>}
   <div style={{minWidth:0,flex:1}}><b style={{fontSize:14}}>{b.provider_name}</b><div style={{fontSize:12,color:"#718394",marginTop:3}}>{b.driver_name?"Driver: "+b.driver_name:"Mitra Travel"}</div><div style={{fontSize:12,color:"#718394"}}>{b.selected_vehicle_brand||b.driver_vehicle_brand||"Kendaraan"} {b.selected_vehicle_model||b.driver_vehicle_model||""}{b.selected_vehicle_plate||b.driver_plate_number?" · "+(b.selected_vehicle_plate||b.driver_plate_number):""}</div></div>
   {(b.selected_vehicle_photo_url||b.driver_vehicle_photo_url)&&<img src={b.selected_vehicle_photo_url||b.driver_vehicle_photo_url} alt="Foto kendaraan" style={{width:82,height:60,objectFit:"cover",borderRadius:9}}/>}
  </div>
  <div style={{marginTop:12,padding:13,borderRadius:13,background:"#f8f6ef"}}><b style={{fontSize:13}}>Rute Perjalanan</b><div style={{fontSize:15,fontWeight:800,marginTop:6}}>{b.origin} → {b.destination}</div><div style={{fontSize:12,color:"#718394",marginTop:7}}>Jadwal Berangkat</div><div style={{fontWeight:700,fontSize:13}}>{b.category==="charter"&&b.charter_date?new Date(String(b.charter_date).slice(0,10)+"T00:00:00").toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"}):b.departure_at?new Date(b.departure_at).toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"}):"Tanggal belum tersedia"}{b.category==="charter"?(b.requested_departure_time?" · "+b.requested_departure_time:""):b.departure_at?" · "+new Date(b.departure_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",hour12:false}):""}</div></div>
  {b.category!=="rental"&&<section style={{marginTop:14,padding:13,border:"1px solid #e6edf0",borderRadius:14}}>
   <h3 style={{fontSize:14,fontWeight:900,margin:"0 0 10px"}}>Titik Jemput & Antar</h3>
   <button type="button" disabled={!passengerMapEnabled} onClick={()=>setDetailMapTarget(detailMapTarget==="pickup"?null:"pickup")} style={{display:"flex",width:"100%",textAlign:"left",gap:10,alignItems:"center",padding:11,border:"1px solid #e6edf0",borderRadius:11,background:passengerMapEnabled?"#f7fbfa":"#eef1f3",color:passengerMapEnabled?"#163247":"#8a969d",cursor:passengerMapEnabled?"pointer":"not-allowed",marginBottom:8}}><span style={{fontSize:19}}>📍</span><span style={{flex:1}}><b style={{fontSize:12,display:"block"}}>Jemput Penumpang</b><span style={{fontSize:12,color:"#718394",display:"block",marginTop:3,overflowWrap:"anywhere"}}>{pickup?.address||"Titik jemput belum tersimpan"}</span></span><b>›</b></button>
   <button type="button" disabled={!passengerMapEnabled} onClick={()=>setDetailMapTarget(detailMapTarget==="destination"?null:"destination")} style={{display:"flex",width:"100%",textAlign:"left",gap:10,alignItems:"center",padding:11,border:"1px solid #e6edf0",borderRadius:11,background:passengerMapEnabled?"#fffaf0":"#eef1f3",color:passengerMapEnabled?"#163247":"#8a969d",cursor:passengerMapEnabled?"pointer":"not-allowed"}}><span style={{fontSize:19}}>🧭</span><span style={{flex:1}}><b style={{fontSize:12,display:"block"}}>Antar Penumpang</b><span style={{fontSize:12,color:"#718394",display:"block",marginTop:3,overflowWrap:"anywhere"}}>{destination?.address||"Titik antar belum tersimpan"}</span></span><b>›</b></button>
   {detailMapTarget&&passengerMapEnabled&&<div style={{marginTop:10}}><div style={{fontSize:11,color:"#718394",marginBottom:6}}>Peta titik jemput dan titik antar</div>{pickup||destination?<TravelRouteMap pickup={pickup} destination={destination} height={250}/>:<div style={{padding:12,background:"#f4f7f8",borderRadius:10,fontSize:12,color:"#718394"}}>Peta akan tampil setelah lokasi dijemput dan diantar tersimpan pada pesanan.</div>}</div>}
  </section>}
  <div style={{marginTop:12,fontSize:12,color:"#718394"}}>Kode: {b.booking_code} · Status: {b.status} · Pembayaran: {b.payment_status}</div>
  {b.category!=="rental"&&["unpaid","rejected"].includes(b.payment_status)&&<section style={{marginTop:14,padding:14,border:"1px solid #dce9e5",borderRadius:14,background:"#f7fbfa"}}>
   <h3 style={{fontSize:15,fontWeight:900,margin:"0 0 8px",color:"#163247"}}>Pembayaran Travel · Transfer BNI</h3>
   <div style={{fontSize:12,color:"#718394"}}>Silakan transfer tepat sesuai total pembayaran ke rekening berikut.</div>
   <div style={{padding:13,borderRadius:11,background:"#fff",marginTop:9,border:"1px solid #e5eeeb"}}>
    <div style={{fontSize:11,color:"#718394",fontWeight:800}}>BANK BNI</div><div style={{fontSize:23,fontWeight:900,letterSpacing:1,color:"#163247",marginTop:3}}>1788471839</div><div style={{fontSize:13,fontWeight:700,color:"#526b7a"}}>PT. ALVI UTAMA KARYA</div>
    <div style={{fontSize:15,fontWeight:900,color:"#b95d19",marginTop:9}}>{money(Number(b.total_amount))}</div>
   </div>
   <label style={{display:"block",marginTop:11,fontSize:12,fontWeight:800,color:"#315366"}}>Upload Foto Bukti Transfer
    <input type="file" accept="image/jpeg,image/png,image/webp" style={{display:"block",width:"100%",marginTop:7,fontSize:12}} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;const fd=new FormData();fd.append("proof",file);try{const r=await fetch("/api/travel/bookings/"+b.id+"/payment-proof",{method:"POST",credentials:"include",body:fd});const d=await r.json();setNotice(r.ok?"Bukti transfer berhasil diunggah. Menunggu konfirmasi admin.":d.error||"Upload bukti transfer gagal.");if(r.ok)await load();}catch{setNotice("Koneksi gagal saat mengunggah bukti transfer.");}}}/>
   </label>
  </section>}
  {b.category!=="rental"&&b.payment_status==="pending_verification"&&<div style={{marginTop:14,padding:13,borderRadius:12,background:"#fff8e8",color:"#875b15",fontSize:13,fontWeight:700}}>⏳ Bukti transfer sudah diterima. Menunggu verifikasi admin RIDE.</div>}
  {b.category!=="rental"&&b.payment_status==="paid"&&<section style={{marginTop:14,padding:15,borderRadius:15,border:"2px solid #168b78",background:"linear-gradient(145deg,#effaf6,#ffffff)"}}>
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><b style={{fontSize:12,letterSpacing:1,color:"#176b5e"}}>E-TIKET RIDE TRAVEL</b><span style={{fontSize:11,fontWeight:800,color:"#168b78",background:"#dff5eb",padding:"5px 8px",borderRadius:20}}>PEMBAYARAN LUNAS</span></div>
   <div style={{fontSize:22,fontWeight:900,color:"#163247",letterSpacing:1,marginTop:12}}>{b.booking_code}</div>
   <div style={{fontSize:15,fontWeight:800,color:"#263f50",marginTop:8}}>{b.origin} → {b.destination}</div>
   <div style={{fontSize:12,color:"#607487",marginTop:6}}>{b.category==="charter"&&b.charter_date?new Date(String(b.charter_date).slice(0,10)+"T"+String(b.requested_departure_time||"00:00")+":00").toLocaleString("id-ID"):(b.departure_at?new Date(b.departure_at).toLocaleString("id-ID"):"Jadwal sesuai pesanan")} · {b.quantity} kursi</div>
   <div style={{fontSize:13,fontWeight:900,color:"#b95d19",marginTop:9}}>{money(Number(b.total_amount))}</div>
   <div style={{fontSize:11,color:"#176b5e",marginTop:10}}>Tiket elektronik berlaku setelah pembayaran diverifikasi admin.</div>
  </section>}
 </section>;
})}
{(bookingDetailId===null?mine:[]).map(b=><section key={b.id} style={card}><div style={{display:"flex",alignItems:"center",gap:8}}>{b.provider_profile_photo?<img src={b.provider_profile_photo} alt={"Foto "+b.provider_name} style={{width:34,height:34,borderRadius:"50%",objectFit:"cover"}}/>:<span style={{width:34,height:34,borderRadius:"50%",background:"#e8eff2",display:"grid",placeItems:"center"}}>👤</span>}<b>{b.provider_name}</b></div><b>{b.title}</b><div>{b.status}</div><div style={{fontSize:12,color:"#607487"}}>Kode: {b.booking_code||"Menunggu kode tiket"} · Pembayaran: {b.payment_status}</div><div style={{fontSize:12,color:"#607487"}}>Metode: {b.payment_method}</div><strong>{money(Number(b.total_amount))}</strong><button type="button" onClick={()=>{setBookingDetailId(Number(b.id));setDetailMapTarget(null);}} style={{...btn,marginTop:10,width:"100%"}}>Lihat Detail Perjalanan</button>{["unpaid","rejected"].includes(b.payment_status)&&<div style={{marginTop:10,padding:10,background:"#f4f7f8",borderRadius:10,fontSize:12}}><b>Instruksi pembayaran</b><div>{b.payment_method==="transfer"?(paymentInstructions.bankAccount?(paymentInstructions.bankName+" · "+paymentInstructions.bankAccount+" · "+paymentInstructions.bankHolder):"Instruksi transfer belum dikonfigurasi admin."):b.payment_method==="ewallet"?(paymentInstructions.ewalletNumber||"Nomor e-wallet belum dikonfigurasi admin."):(paymentInstructions.qrisImageUrl?"Scan QRIS berikut:":"QRIS belum dikonfigurasi admin.")}{b.payment_method==="qris"&&paymentInstructions.qrisImageUrl&&<img src={paymentInstructions.qrisImageUrl} alt="QRIS pembayaran RIDE" style={{width:180,maxWidth:"100%",marginTop:8,borderRadius:8}}/>}</div><label style={{display:"block",marginTop:8}}>Unggah bukti pembayaran<input type="file" accept="image/*" style={{display:"block",marginTop:6}} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;const fd=new FormData();fd.append("proof",file);const r=await fetch("/api/travel/bookings/"+b.id+"/payment-proof",{method:"POST",credentials:"include",body:fd});const d=await r.json();setNotice(r.ok?"Bukti pembayaran terkirim dan menunggu verifikasi admin.":d.error||"Upload gagal.");load();}}/></label></div>}{b.category!=="rental"&&b.payment_status==="paid"&&<div style={{marginTop:10,padding:12,border:"1px solid #9bd5c0",borderRadius:12,background:"#effaf6"}}><b style={{fontSize:12,color:"#176b5e"}}>🎟️ E-TIKET TRAVEL TERBIT</b><div style={{fontSize:18,fontWeight:900,letterSpacing:1,marginTop:4,color:"#163247"}}>{b.booking_code}</div><div style={{fontSize:13,fontWeight:700,marginTop:4}}>{b.origin} → {b.destination}</div><div style={{fontSize:11,color:"#607487",marginTop:4}}>{b.departure_at?new Date(b.departure_at).toLocaleString("id-ID"):""} · {b.quantity} kursi</div></div>}{b.category==="rental"&&["accepted","completed"].includes(b.status)&&<button style={{...btn,marginTop:10}} onClick={async()=>{const r=await fetch("/api/travel/bookings/"+b.id+"/ticket",{credentials:"include"});const d=await r.json();setNotice(r.ok?"E-tiket "+d.ticket.booking_code+" · "+d.ticket.title:d.error||"Tiket tidak tersedia.");}}>Lihat e-tiket</button>}{b.status==="pending"&&<button style={{...btn,marginTop:10,marginLeft:8,background:"#a33"}} onClick={async()=>{if(!confirm("Batalkan permintaan pesanan ini?"))return;const r=await fetch("/api/travel/bookings/"+b.id+"/cancel",{method:"PATCH",credentials:"include"});const d=await r.json();setNotice(r.ok?"Pesanan dibatalkan.":d.error||"Gagal membatalkan.");load();}}>Batalkan</button>}<button style={{...btn,marginTop:10,background:b.payment_status==="paid"?"#e8f1f3":"#eef1f3",color:b.payment_status==="paid"?"#315366":"#8a969d",boxShadow:"none",cursor:b.payment_status==="paid"?"pointer":"not-allowed"}} disabled={b.payment_status!=="paid"} onClick={()=>openTravelChat(b.id)}>{b.payment_status==="paid"?"Chat dengan Mitra":"Chat tersedia setelah verifikasi pembayaran"}</button>{chatBookingId===b.id&&b.payment_status==="paid"&&<div style={{marginTop:12,paddingTop:12,borderTop:"1px solid #edf2f4"}}><div style={{maxHeight:240,overflowY:"auto",display:"grid",gap:7,padding:9,background:"#f5f8fa",borderRadius:12}}>{travelMessages.map(m=><div key={m.id} style={{justifySelf:m.sender_role==="pengguna"?"end":"start",maxWidth:"86%",padding:"8px 10px",borderRadius:11,background:m.sender_role==="pengguna"?"#dff4ed":"#fff"}}><div style={{fontSize:10,color:"#647789"}}>{m.sender_name||"Mitra RIDE"}</div><div style={{fontSize:13,whiteSpace:"pre-wrap"}}>{m.message}</div></div>)}{!travelMessages.length&&<div style={{fontSize:12,color:"#708394"}}>Belum ada pesan.</div>}</div><div style={{display:"flex",gap:7,marginTop:8}}><input value={travelChatDraft} onChange={e=>setTravelChatDraft(e.target.value)} placeholder="Tulis pesan untuk mitra..." style={{...input,margin:0,flex:1}}/><button style={btn} disabled={chatSending||!travelChatDraft.trim()} onClick={sendTravelChat}>Kirim</button></div></div>}</section>)}{!mine.length&&<p>Belum ada pesanan.</p>}</>}
 {partnerOnly&&(tab==="home"||(rentalOnly&&tab==="provider"))&&<>{travelPartner&&<section style={card}><h2 style={{fontWeight:900,fontSize:21,margin:"0 0 6px"}}>Home Mitra Travel</h2><p style={{margin:"0 0 14px",fontSize:13,color:"#607487"}}>Pantau pesanan berjalan dan jadwal/rute yang sedang Anda tawarkan.</p><div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10}}><div style={{background:"#eaf7f4",padding:14,borderRadius:15}}><div style={{fontSize:11,color:"#56716c"}}>Pesanan berjalan</div><b style={{fontSize:24,color:"#116b62"}}>{providerBookings.filter(b=>!["completed","rejected","cancelled","no_show"].includes(b.status)).length}</b></div><div style={{background:"#eef3f8",padding:14,borderRadius:15}}><div style={{fontSize:11,color:"#56716c"}}>Rute/jadwal aktif</div><b style={{fontSize:24,color:"#14334a"}}>{providerListings.filter(l=>l.is_active).length}</b></div></div><div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:14}}><button style={btn} onClick={()=>setTab("create")}>＋ Buat rute</button><button style={{...btn,background:"#e8f1f3",color:"#315366",boxShadow:"none"}} onClick={()=>setTab("orders")}>Lihat pesanan</button></div></section>}
{travelPartner&&<div style={{marginTop:4}}>
<div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12,marginBottom:16}}>
{[
{icon:"💰",label:"Pendapatan Hari Ini",value:money(partnerDashboard?.todayIncome??0),color:"#1a7a6a"},
{icon:"📋",label:"Order Hari Ini",value:(partnerDashboard?.todayOrders??0)+" Order",color:"#1a7a6a"},
{icon:"⭐",label:"Rating Saya",value:partnerDashboard?.ratingAvailable?Number(partnerDashboard.rating).toFixed(1)+" / 5.0":"Belum tersedia",color:"#d99a17"}
].map(x=><div key={x.label} style={{background:"#fff",borderRadius:18,padding:"16px 14px",boxShadow:"0 2px 8px rgba(0,0,0,.06)"}}><div style={{fontSize:25,marginBottom:8}}>{x.icon}</div><div style={{fontSize:11,color:"#9aa5b4",marginBottom:4}}>{x.label}</div><div style={{fontSize:16,fontWeight:800,color:x.color}}>{x.value}</div></div>)}
</div>

<section style={{background:"#fff",borderRadius:18,padding:"18px 16px",marginBottom:16,boxShadow:"0 2px 8px rgba(0,0,0,.06)"}}>
<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:8}}><b style={{fontSize:14,color:"#1a2a3a"}}>📊 Grafik Pendapatan</b><div style={{display:"flex",gap:7}}>{(["minggu","bulan"] as const).map(m=><button key={m} onClick={()=>setPartnerChartMode(m)} style={{padding:"5px 12px",borderRadius:20,border:partnerChartMode===m?"none":"1px solid #d0dce8",background:partnerChartMode===m?"rgba(26,122,106,.12)":"transparent",color:partnerChartMode===m?"#1a7a6a":"#7a8a9a",fontWeight:partnerChartMode===m?800:500,fontSize:11}}>{m==="minggu"?"Minggu":"Bulan"}</button>)}</div></div>
<div style={{display:"flex",alignItems:"flex-end",gap:6,height:112,paddingTop:18}}>{travelChart.map((x:any,i:number)=>{const max=Math.max(1,...travelChart.map((v:any)=>Number(v.value)||0));const value=Number(x.value)||0;const h=Math.max(value>0?value/max*78:4,4);return <div key={x.label} style={{flex:1,minWidth:0,display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>{value>0&&<span style={{fontSize:8,color:"#7a8a9a",whiteSpace:"nowrap"}}>{value>=1000000?(value/1000000).toFixed(1)+"jt":Math.round(value/1000)+"rb"}</span>}<div style={{height:h,width:"100%",borderRadius:"6px 6px 0 0",background:i===travelChart.length-1?"linear-gradient(180deg,#f5a623,#ea8c00)":"linear-gradient(180deg,#1a7a6a,#1a3a5c)"}}/><span style={{fontSize:9,color:"#7a8a9a"}}>{x.label}</span></div>})}</div>
<div style={{display:"flex",justifyContent:"space-between",marginTop:12,paddingTop:12,borderTop:"1px solid #f0f4f8"}}><div><div style={{fontSize:11,color:"#9aa5b4"}}>{partnerChartMode==="minggu"?"Total Minggu Ini":"Total 6 Bulan"}</div><b style={{fontSize:14,color:"#ea580c"}}>{money(travelChartTotal)}</b></div><div style={{textAlign:"right"}}><div style={{fontSize:11,color:"#9aa5b4"}}>Terbaik</div><b style={{fontSize:14,color:"#1a7a6a"}}>{money(travelChartBest)}</b></div></div>
</section>

<section style={{background:"#fff",borderRadius:18,padding:"18px 16px",marginBottom:16,boxShadow:"0 2px 8px rgba(0,0,0,.06)"}}><b style={{fontSize:14,color:"#1a2a3a",display:"block",marginBottom:14}}>📋 Order Terakhir</b>
{(partnerDashboard?.recentOrders??[]).slice(0,5).map((o:any,i:number)=><div key={o.id} style={{display:"flex",alignItems:"center",gap:10,paddingTop:i?10:0,marginTop:i?10:0,borderTop:i?"1px solid #f0f4f8":"none"}}><div style={{width:42,height:42,borderRadius:12,background:"#f0f4f8",display:"grid",placeItems:"center",fontSize:20,flexShrink:0}}>🚌</div><div style={{flex:1,minWidth:0}}><b style={{fontSize:13,color:"#1a2a3a"}}>{o.customer_name}</b><div style={{fontSize:11,color:"#9aa5b4",marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{o.title} · {new Date(o.created_at).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"})}</div><div style={{fontSize:10,color:"#7a8a9a",marginTop:2}}>Status: {o.status} · Pembayaran: {o.payment_status}</div></div><div style={{fontSize:12,fontWeight:800,color:"#ea8b20",whiteSpace:"nowrap"}}>{money(Number(o.total_amount))}</div></div>)}
{!(partnerDashboard?.recentOrders??[]).length&&<div style={{fontSize:13,color:"#8a98a6",textAlign:"center",padding:"12px 0"}}>Belum ada pesanan Travel.</div>}
</section>
</div>}
{rentalOnly&&<section style={card}><h3 style={{fontWeight:800,marginBottom:12}}>Data driver dan kendaraan</h3><form onSubmit={createDriver}><label style={{display:"block",fontSize:12,fontWeight:700}}>Nama driver<input style={input} value={driverForm.name} onChange={e=>setDriverForm({...driverForm,name:e.target.value})}/></label><label style={{display:"block",fontSize:12,fontWeight:700}}>Jenis kendaraan<select style={input} value={driverForm.vehicleType} onChange={e=>setDriverForm({...driverForm,vehicleType:e.target.value})}><option value="car">Mobil</option><option value="motorcycle">Motor</option></select></label>{["vehicleBrand","vehicleModel","vehicleColor","plateNumber"].map((k)=><label key={k} style={{display:"block",fontSize:12,fontWeight:700}}>{({vehicleBrand:"Merek kendaraan",vehicleModel:"Model kendaraan",vehicleColor:"Warna kendaraan",plateNumber:"Nomor polisi"} as any)[k]}<input style={input} value={driverForm[k]} onChange={e=>setDriverForm({...driverForm,[k]:e.target.value})}/></label>)}<label style={{display:"block",fontSize:12,fontWeight:700}}>Foto diri driver (terlihat oleh pengguna)<input required type="file" accept="image/*" onChange={e=>setDriverPhoto(e.target.files?.[0]||null)} style={{display:"block",margin:"8px 0 14px"}}/></label><label style={{display:"block",fontSize:12,fontWeight:700}}>Foto kendaraan (terlihat oleh pengguna)<input required type="file" accept="image/*" onChange={e=>setVehiclePhoto(e.target.files?.[0]||null)} style={{display:"block",margin:"8px 0 14px"}}/></label><label style={{display:"block",fontSize:12,fontWeight:700}}>Foto/scan SIM (dokumen privat untuk verifikasi)<input required type="file" accept="image/*" onChange={e=>setSimDocument(e.target.files?.[0]||null)} style={{display:"block",margin:"8px 0 14px"}}/></label><label style={{display:"block",fontSize:12,fontWeight:700}}>Foto/scan STNK (dokumen privat untuk verifikasi)<input required type="file" accept="image/*" onChange={e=>setStnkDocument(e.target.files?.[0]||null)} style={{display:"block",margin:"8px 0 14px"}}/></label><button style={btn}>Simpan profil driver & kendaraan</button></form>{drivers.map(d=><div key={d.id} style={{display:"flex",gap:10,alignItems:"center",padding:10,borderTop:"1px solid #edf2f4"}}>{d.photo_url?<img src={d.photo_url} alt={d.name} style={{width:48,height:48,objectFit:"cover",borderRadius:50}}/>:null}<span style={{fontSize:12,flex:1}}><b>{d.name}</b><br/>{d.vehicle_brand} {d.vehicle_model} · {d.plate_number}<br/>SIM: {d.has_sim_document?"Terunggah":"Belum ada"} · STNK: {d.has_stnk_document?"Terunggah":"Belum ada"}</span>{d.vehicle_photo_url?<img src={d.vehicle_photo_url} alt="Foto kendaraan" style={{width:76,height:55,objectFit:"cover",borderRadius:8}}/>:null}<button style={{...btn,padding:8,background:d.is_active?"#a33":"#168b78"}} onClick={async()=>{await fetch("/api/travel/provider/drivers/"+d.id,{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({isActive:!d.is_active})});load();}}>{d.is_active?"Nonaktifkan":"Aktifkan"}</button></div>)}</section>}{rentalOnly&&<section id="travel-create-listing" style={card}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><h3 style={{fontWeight:800,marginBottom:12}}>{travelPartner?"Buat jadwal":"Publikasikan layanan"}</h3>{travelPartner&&<button type="button" onClick={()=>setTab("home")} style={{...btn,background:"#e8f1f3",color:"#315366",boxShadow:"none",padding:"7px 11px",marginBottom:10}}>Tutup</button>}</div><form onSubmit={create}>{!rentalOnly&&<label style={{fontSize:12,fontWeight:700}}>Kategori<select style={input} value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option value="schedule">Jadwal tetap</option><option value="charter">Carter</option></select></label>}{form.category!=="rental"&&travelPartner&&<label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466"}}>Kendaraan yang Digunakan *<select required value={form.vehicleSelectionId||""} onChange={e=>setForm({...form,vehicleSelectionId:e.target.value})} style={input}><option value="">Pilih kendaraan untuk jadwal ini</option>{initialTravelVehicle&&<option value={"initial-"+initialTravelVehicle.id}>Kendaraan awal · {initialTravelVehicle.vehicle_brand||initialTravelVehicle.vehicleBrand||"Kendaraan"} {initialTravelVehicle.vehicle_model||initialTravelVehicle.vehicleModel||""} · {initialTravelVehicle.plate_number||initialTravelVehicle.plateNumber||"Plat belum tercatat"}</option>}{providerVehicles.filter((v:any)=>v.status==="approved").map((v:any)=><option key={v.id} value={"additional-"+v.id}>{v.vehicle_brand} {v.vehicle_model} · {v.plate_number}</option>)}</select>{!initialTravelVehicle&&!providerVehicles.some((v:any)=>v.status==="approved")&&<span style={{display:"block",fontSize:11,color:"#b45309",marginTop:-8,marginBottom:12}}>Belum ada kendaraan yang disetujui admin. Tambahkan kendaraan dan tunggu persetujuan admin sebelum membuat jadwal.</span>}</label>}{form.category==="rental"?<><label style={{fontSize:12,fontWeight:700}}>Jenis kendaraan<select style={input} value={form.vehicleType} onChange={e=>setForm({...form,vehicleType:e.target.value})}><option value="car">Mobil</option><option value="motorcycle">Motor</option></select></label><label style={{fontSize:12,fontWeight:700}}>Metode rental<select style={input} value={form.rentalMode} onChange={e=>setForm({...form,rentalMode:e.target.value})}><option value="self_drive">Lepas kunci</option><option value="with_driver">Dengan driver</option></select></label>{field("city","Kota layanan")}</>:<><label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466"}}>Kendaraan yang Digunakan *<select required value={form.vehicleSelectionId||""} onChange={e=>setForm({...form,vehicleSelectionId:e.target.value})} style={input}><option value="">Pilih kendaraan untuk jadwal ini</option>{initialTravelVehicle&&<option value={initialTravelVehicle.id}>Kendaraan awal · {initialTravelVehicle.vehicle_brand||"Kendaraan"} {initialTravelVehicle.vehicle_model||""} · {initialTravelVehicle.plate_number||"Plat belum tercatat"}</option>}{providerVehicles.filter((v:any)=>v.status==="approved").map((v:any)=><option key={v.id} value={"additional-"+v.id}>{v.vehicle_brand} {v.vehicle_model} · {v.plate_number}</option>)}</select></label>{selectedTravelVehicle?<div style={{display:"flex",alignItems:"center",gap:10,padding:10,margin:"-4px 0 14px",border:"1px solid #dce9ed",borderRadius:13,background:"#f7fbfc"}}>{selectedTravelVehicle.vehicle_photo_url&&<img src={selectedTravelVehicle.vehicle_photo_url} alt="Kendaraan yang dipilih" style={{width:68,height:54,objectFit:"cover",borderRadius:9}}/>}<div style={{fontSize:12,color:"#40566b"}}><b style={{color:"#163247"}}>{selectedTravelVehicle.vehicle_brand||"Kendaraan"} {selectedTravelVehicle.vehicle_model||""}</b><div>Plat nomor: <b>{selectedTravelVehicle.plate_number||"Belum tercatat"}</b></div><div style={{color:"#168b78",fontSize:10,fontWeight:700}}>Kendaraan ini akan digunakan pada jadwal</div></div></div>:approvedTravelVehicles.length===0?<div style={{fontSize:11,color:"#b45309",background:"#fff7ed",padding:10,borderRadius:10,margin:"-4px 0 14px"}}>Belum ada kendaraan yang dapat dipilih. Tambahkan kendaraan di menu Akun dan tunggu persetujuan admin.</div>:null}<label style={{display:"block",fontSize:12,fontWeight:700,color:"#415466"}}>Kota asal<button type="button" onClick={async()=>{setRegionTarget("origin");setRegionLevel("province");setRegionProvince(null);setRegionRegencies([]);setRegionSearch("");setRegionLoading(true);try{if(!regionProvinces.length){const r=await fetch("https://www.emsifa.com/api-wilayah-indonesia/v2/provinces.json");const d=await r.json();setRegionProvinces(d.data??[]);}}catch{setNotice("Daftar provinsi gagal dimuat. Periksa koneksi internet.");setRegionTarget(null);}finally{setRegionLoading(false);}}} style={{...input,textAlign:"left",background:"#f9fcfd",cursor:"pointer",color:form.origin?"#163247":"#8797a5"}}>{form.origin||"Pilih provinsi lalu kabupaten/kota"}</button></label><label style={{display:"block",fontSize:12,fontWeight:700,color:"#415466"}}>Kota tujuan<button type="button" onClick={async()=>{setRegionTarget("destination");setRegionLevel("province");setRegionProvince(null);setRegionRegencies([]);setRegionSearch("");setRegionLoading(true);try{if(!regionProvinces.length){const r=await fetch("https://www.emsifa.com/api-wilayah-indonesia/v2/provinces.json");const d=await r.json();setRegionProvinces(d.data??[]);}}catch{setNotice("Daftar provinsi gagal dimuat. Periksa koneksi internet.");setRegionTarget(null);}finally{setRegionLoading(false);}}} style={{...input,textAlign:"left",background:"#f9fcfd",cursor:"pointer",color:form.destination?"#163247":"#8797a5"}}>{form.destination||"Pilih provinsi lalu kabupaten/kota"}</button></label>{field("departureAt","Tanggal dan waktu berangkat","datetime-local")}</>}{field("price","Harga (Rp)","number")}{form.category!=="rental"&&field("seats","Kapasitas penumpang","number")}<button type="submit" disabled={creatingListing} style={{...btn,opacity:creatingListing?.65:1,cursor:creatingListing?"wait":"pointer"}}>{creatingListing?"Mempublikasikan...":"Publikasikan layanan"}</button></form></section>}{rentalOnly&&<><h3 style={{fontWeight:800,margin:"18px 0 10px"}}>Pesanan masuk</h3>{providerBookings.map(b=>{
 const pickup=pointFromBooking(b,"pickup"),destination=pointFromBooking(b,"destination");
 return <section key={b.id} style={card}>
  <b>{b.title}</b><div>{b.customer_name} · {money(Number(b.total_amount))}</div>
  <div style={{fontSize:12,color:"#718394",marginTop:5}}>{b.origin?b.origin+" → "+b.destination:""}{b.departure_at?" · "+new Date(b.departure_at).toLocaleString("id-ID"):""}</div>
  {b.category!=="rental"&&<div style={{marginTop:14,paddingTop:12,borderTop:"1px solid #edf2f4"}}>
   <div style={{fontSize:13,fontWeight:900,color:"#176b5e"}}>Titik Jemput Penumpang</div><div style={{fontSize:12,color:"#526b7a",margin:"4px 0 10px",overflowWrap:"anywhere"}}>{pickup?.address||"Penumpang belum menentukan titik jemput."}</div>
   <div style={{fontSize:13,fontWeight:900,color:"#a16b19"}}>Titik Antar Penumpang</div><div style={{fontSize:12,color:"#526b7a",margin:"4px 0 10px",overflowWrap:"anywhere"}}>{destination?.address||"Penumpang belum menentukan titik antar."}</div>
   {pickup||destination?<TravelRouteMap pickup={pickup} destination={destination} height={235}/>:<div style={{padding:12,borderRadius:11,background:"#f5f8fa",fontSize:12,color:"#718394"}}>Peta akan muncul setelah penumpang menyimpan titik jemput dan titik antar.</div>}
  </div>}
  <div style={{marginTop:8,fontSize:12}}>Status: {b.status} · Pembayaran: {b.payment_status}</div>{b.category!=="rental"&&b.payment_status==="paid"&&<div style={{marginTop:10,padding:12,border:"1px solid #9bd5c0",borderRadius:12,background:"#effaf6"}}><b style={{fontSize:12,color:"#176b5e"}}>🎟️ E-TIKET PESANAN SUDAH TERBIT</b><div style={{fontSize:18,fontWeight:900,letterSpacing:1,color:"#163247",marginTop:4}}>{b.booking_code}</div><div style={{fontSize:12,color:"#526b7a",marginTop:4}}>{b.customer_name} · {b.quantity} penumpang</div></div>}
  {b.status==="pending"&&b.payment_status==="paid"&&<div style={{display:"flex",gap:8,marginTop:10}}><button style={btn} onClick={()=>changeStatus(b.id,"accepted")}>Terima</button><button style={{...btn,background:"#b83232"}} onClick={()=>changeStatus(b.id,"rejected")}>Tolak</button></div>}
 </section>;
})}</>}
 </>}
 
 {travelPartner&&tab==="create"&&<section id="travel-create-listing" style={card}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><h3 style={{fontWeight:800,marginBottom:12}}>{travelPartner?"Buat jadwal":"Publikasikan layanan"}</h3>{travelPartner&&<button type="button" onClick={()=>setTab("home")} style={{...btn,background:"#e8f1f3",color:"#315366",boxShadow:"none",padding:"7px 11px",marginBottom:10}}>Tutup</button>}</div><form onSubmit={create}>{!rentalOnly&&<div style={{marginBottom:14}}>
 <div style={{fontSize:12,fontWeight:800,color:"#415466",marginBottom:8}}>Kategori layanan</div>
 <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,padding:5,borderRadius:17,background:"#f0f5f6",border:"1px solid #e1ebed"}}>
  <button type="button" onClick={()=>setForm((prev:any)=>({...prev,category:"schedule"}))} aria-pressed={form.category==="schedule"} style={{minHeight:56,border:form.category==="schedule"?"1px solid transparent":"1px solid #e0e8eb",borderRadius:13,background:form.category==="schedule"?"linear-gradient(135deg,#168b78,#116b62)":"#fff",color:form.category==="schedule"?"#fff":"#506777",fontWeight:900,fontSize:13,display:"flex",alignItems:"center",justifyContent:"center",gap:7,boxShadow:form.category==="schedule"?"0 5px 12px #14796c24":"none",cursor:"pointer"}}>
   <span style={{fontSize:18}}>▦</span> Jadwal Tetap
  </button>
  <button type="button" onClick={()=>setForm((prev:any)=>({...prev,category:"charter"}))} aria-pressed={form.category==="charter"} style={{minHeight:56,border:form.category==="charter"?"1px solid transparent":"1px solid #e0e8eb",borderRadius:13,background:form.category==="charter"?"linear-gradient(135deg,#168b78,#116b62)":"#fff",color:form.category==="charter"?"#fff":"#506777",fontWeight:900,fontSize:13,display:"flex",alignItems:"center",justifyContent:"center",gap:7,boxShadow:form.category==="charter"?"0 5px 12px #14796c24":"none",cursor:"pointer"}}>
   <span style={{fontSize:18}}>🚘</span> Carter
  </button>
 </div>
</div>}{form.category==="rental"?<><label style={{fontSize:12,fontWeight:700}}>Jenis kendaraan<select style={input} value={form.vehicleType} onChange={e=>setForm({...form,vehicleType:e.target.value})}><option value="car">Mobil</option><option value="motorcycle">Motor</option></select></label><label style={{fontSize:12,fontWeight:700}}>Metode rental<select style={input} value={form.rentalMode} onChange={e=>setForm({...form,rentalMode:e.target.value})}><option value="self_drive">Lepas kunci</option><option value="with_driver">Dengan driver</option></select></label>{field("city","Kota layanan")}</>:<>{travelPartner&&form.category!=="rental"&&<><label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466"}}>Kendaraan yang Digunakan *<select required value={form.vehicleSelectionId||""} onChange={e=>setForm({...form,vehicleSelectionId:e.target.value})} style={input}><option value="">Pilih kendaraan untuk jadwal ini</option>{initialTravelVehicle&&<option value={initialTravelVehicle.id}>Kendaraan awal pendaftaran · {initialTravelVehicle.vehicle_brand||initialTravelVehicle.vehicleBrand||"Kendaraan"} {initialTravelVehicle.vehicle_model||initialTravelVehicle.vehicleModel||""} · {initialTravelVehicle.plate_number||initialTravelVehicle.plateNumber||"Plat belum tercatat"}</option>}{providerVehicles.filter((v:any)=>v.status==="approved").map((v:any)=><option key={v.id} value={"additional-"+v.id}>{v.vehicle_brand} {v.vehicle_model} · {v.plate_number}</option>)}</select></label>{selectedTravelVehicle&&<div style={{display:"flex",alignItems:"center",gap:10,padding:10,margin:"-4px 0 14px",border:"1px solid #dce9ed",borderRadius:13,background:"#f7fbfc"}}>{selectedTravelVehicle.vehicle_photo_url&&<img src={selectedTravelVehicle.vehicle_photo_url} alt="Kendaraan yang dipilih" style={{width:68,height:54,objectFit:"cover",borderRadius:9}}/>}<div style={{fontSize:12,color:"#40566b"}}><b style={{color:"#163247"}}>{selectedTravelVehicle.vehicle_brand||selectedTravelVehicle.vehicleBrand||"Kendaraan"} {selectedTravelVehicle.vehicle_model||selectedTravelVehicle.vehicleModel||""}</b><div>Plat nomor: <b>{selectedTravelVehicle.plate_number||selectedTravelVehicle.plateNumber||"Belum tercatat"}</b></div></div></div>}{!initialTravelVehicle&&!providerVehicles.some((v:any)=>v.status==="approved")&&<div style={{fontSize:11,color:"#b45309",background:"#fff7ed",padding:10,borderRadius:10,margin:"-4px 0 14px"}}>Belum ada kendaraan yang disetujui admin. Silakan tambahkan kendaraan di menu Akun dan tunggu persetujuan admin.</div>}</>}<label style={{display:"block",fontSize:12,fontWeight:700,color:"#415466"}}>Kota asal<button type="button" onClick={async()=>{setRegionTarget("origin");setRegionLevel("province");setRegionProvince(null);setRegionRegencies([]);setRegionSearch("");setRegionLoading(true);try{if(!regionProvinces.length){const r=await fetch("https://www.emsifa.com/api-wilayah-indonesia/v2/provinces.json");const d=await r.json();if(!Array.isArray(d.data))throw new Error("Invalid province data");setRegionProvinces(d.data);}}catch{setNotice("Daftar provinsi gagal dimuat. Coba kembali.");setRegionTarget(null);}finally{setRegionLoading(false);}}} style={{...input,textAlign:"left",background:"#f9fcfd",cursor:"pointer",color:form.origin?"#163247":"#8797a5"}}>{form.origin||"Pilih provinsi lalu kabupaten/kota"}</button></label><label style={{display:"block",fontSize:12,fontWeight:700,color:"#415466"}}>Kota tujuan<button type="button" onClick={async()=>{setRegionTarget("destination");setRegionLevel("province");setRegionProvince(null);setRegionRegencies([]);setRegionSearch("");setRegionLoading(true);try{if(!regionProvinces.length){const r=await fetch("https://www.emsifa.com/api-wilayah-indonesia/v2/provinces.json");const d=await r.json();if(!Array.isArray(d.data))throw new Error("Invalid province data");setRegionProvinces(d.data);}}catch{setNotice("Daftar provinsi gagal dimuat. Coba kembali.");setRegionTarget(null);}finally{setRegionLoading(false);}}} style={{...input,textAlign:"left",background:"#f9fcfd",cursor:"pointer",color:form.destination?"#163247":"#8797a5"}}>{form.destination||"Pilih provinsi lalu kabupaten/kota"}</button></label>{form.category==="schedule"
  ? field("departureAt","Tanggal dan waktu berangkat","datetime-local")
  : <>
    <label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466"}}>Tanggal ketersediaan Carter
     <input type="date" required min={charterLocalToday} value={form.charterDate||""} onChange={e=>setForm({...form,charterDate:e.target.value})} style={input}/>
    </label>
    <div style={{marginBottom:14}}>
     <div style={{fontSize:12,fontWeight:800,color:"#415466",marginBottom:8}}>Jam operasional Carter</div>
     <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8}}>
      <button type="button" onClick={()=>setForm({...form,charterAvailabilityMode:"24_hours"})} aria-pressed={form.charterAvailabilityMode==="24_hours"} style={{...btn,minHeight:48,padding:"9px 8px",fontSize:13,background:form.charterAvailabilityMode==="24_hours"?"linear-gradient(135deg,#168b78,#116b62)":"#edf3f5",color:form.charterAvailabilityMode==="24_hours"?"#fff":"#315366",boxShadow:"none",border:form.charterAvailabilityMode==="24_hours"?"1px solid transparent":"1px solid #dbe6eb"}}>24 Jam</button>
      <button type="button" onClick={()=>setForm({...form,charterAvailabilityMode:"specific_hours"})} aria-pressed={form.charterAvailabilityMode==="specific_hours"} style={{...btn,minHeight:48,padding:"9px 8px",fontSize:13,background:form.charterAvailabilityMode==="specific_hours"?"linear-gradient(135deg,#168b78,#116b62)":"#edf3f5",color:form.charterAvailabilityMode==="specific_hours"?"#fff":"#315366",boxShadow:"none",border:form.charterAvailabilityMode==="specific_hours"?"1px solid transparent":"1px solid #dbe6eb"}}>Jam tertentu</button>
     </div>
    </div>
    {form.charterAvailabilityMode==="specific_hours"&&<div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10}}>
     <label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466"}}>Jam mulai
      <input type="time" required value={form.charterStartTime||""} onChange={e=>setForm({...form,charterStartTime:e.target.value})} style={input}/>
     </label>
     <label style={{display:"block",fontSize:12,fontWeight:800,color:"#415466"}}>Jam selesai
      <input type="time" required value={form.charterEndTime||""} onChange={e=>setForm({...form,charterEndTime:e.target.value})} style={input}/>
     </label>
    </div>}
   </>}</>}{field("price","Harga (Rp)","number")}<div style={{fontSize:11,color:"#718394",marginTop:-7,marginBottom:12,lineHeight:1.5}}>Biaya layanan RIDE sebesar 5% dari pembayaran pengguna. Mitra dapat memperhitungkan tambahan 5% saat menentukan harga.</div>{form.category!=="rental"&&field("seats","Kapasitas penumpang","number")}<button style={btn}>Publikasikan layanan</button></form></section>}
 {travelPartner&&tab==="orders"&&<section style={{background:"transparent",border:0,boxShadow:"none",padding:0,margin:0}}>
<h2 style={{fontSize:22,fontWeight:800,color:"#1a2a3a",margin:"0 0 16px",lineHeight:1.25}}>Pesanan</h2>
<div style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"}}>
{([{id:"active",label:"Order Aktif",count:providerBookings.filter((b:any)=>!["completed","rejected","cancelled","no_show"].includes(String(b.status||"").toLowerCase())).length},{id:"history",label:"Riwayat",count:new Set(providerBookings.filter((b:any)=>b.category!=="rental"&&["completed","rejected","cancelled","no_show"].includes(String(b.status||"").toLowerCase())).map((b:any)=>String(b.listing_id??b.id))).size}] as const).map(item=><button key={item.id} type="button" onClick={()=>setProviderOrdersView(item.id)} style={{display:"flex",alignItems:"center",gap:6,padding:"8px 18px",borderRadius:24,border:providerOrdersView===item.id?"none":"1.5px solid #d0dce8",background:providerOrdersView===item.id?"#1a3a5c":"#fff",color:providerOrdersView===item.id?"#fff":"#7a8a9a",fontWeight:providerOrdersView===item.id?700:500,fontSize:13,cursor:"pointer"}}>
{item.label}<span style={{minWidth:20,height:20,borderRadius:10,background:providerOrdersView===item.id?"rgba(255,255,255,.25)":"#e8f0f8",color:providerOrdersView===item.id?"#fff":"#4a5a6a",fontSize:11,fontWeight:700,display:"flex",alignItems:"center",justifyContent:"center",padding:"0 5px"}}>{item.count}</span></button>)}
</div>
{inTransitTrackingKey&&<div style={{margin:"0 0 12px",padding:11,borderRadius:12,background:trackingGpsError?"#fff2ef":"#eaf7f3",color:trackingGpsError?"#a43c33":"#176b5e",fontSize:12,fontWeight:700,lineHeight:1.45}}>{trackingGpsError||"GPS aktif. Posisi kendaraan sedang dibagikan kepada penumpang — saat menuju titik jemput maupun saat menuju kota tujuan."}</div>}
{providerOrdersView==="active"&&<section style={{background:"#fff",border:"1px solid #e6e0d5",borderRadius:15,padding:14,marginBottom:13,color:"#26221d"}}>
 <h3 style={{fontSize:16,fontWeight:900,margin:"0 0 10px",color:"#263c4c"}}>Jadwal Saya</h3>
 {activeTravelListings.map((l:any)=>{
  const hasPassengers=Number(l.online_seats||0)>0;
  return <div key={l.id} style={{padding:"11px 0",borderTop:"1px solid #eee8df"}}>
   <div style={{fontWeight:900,fontSize:14,lineHeight:1.35}}>{l.title}</div>
   <div style={{fontSize:12,color:"#8b8176",marginTop:4}}>{l.origin?l.origin+" → "+l.destination:l.city||"Rute Travel"}{l.category==="charter"&&l.charter_date?" · "+new Date(String(l.charter_date).slice(0,10)+"T00:00:00").toLocaleDateString("id-ID")+" · "+(l.charter_availability_mode==="specific_hours"?"Jam operasional "+String(l.charter_start_time||"").slice(0,5)+"–"+String(l.charter_end_time||"").slice(0,5):"24 Jam"):l.departure_at?" · "+new Date(l.departure_at).toLocaleString("id-ID"):""}</div>
   <div style={{fontSize:12,marginTop:7}}>Status: <b>{l.schedule_status==="departed"?"Sudah berangkat":l.schedule_status==="full"?"Kapasitas penuh":l.schedule_status==="closed"?"Ditutup mitra":"Tersedia"}</b></div>
   <div style={{fontSize:12,marginTop:4}}>Kursi dipesan: {Number(l.online_seats||0)} · Sisa: {Number(l.available_seats||0)}</div>
   {l.schedule_status!=="departed"&&<button type="button" disabled={hasPassengers} title={hasPassengers?"Jadwal tidak dapat diubah karena sudah ada penumpang yang memesan.":""} style={{...btn,marginTop:9,background:l.is_active?"#a33":"#1a7a6a",opacity:hasPassengers?0.45:1,cursor:hasPassengers?"not-allowed":"pointer"}} onClick={async()=>{
    if(hasPassengers)return;
    const r=await fetch("/api/travel/provider/listings/"+l.id,{method:"PATCH",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({isActive:!l.is_active})});
    const d=await r.json();
    setNotice(r.ok?(l.is_active?"Jadwal ditutup permanen dan dipindahkan ke Riwayat. Untuk beroperasi kembali, buat jadwal baru.":"Jadwal dibuka kembali dan muncul di Order Aktif."):d.error||"Tidak dapat mengubah jadwal.");
    await load();
   }}>Tutup Jadwal</button>}
   {hasPassengers&&<div style={{fontSize:11,color:"#a35b27",fontWeight:700,marginTop:6}}>Jadwal tidak dapat ditutup karena sudah ada penumpang yang memesan.</div>}
  </div>;
 })}
 {activeTravelListings.length===0&&<div style={{fontSize:12,color:"#85796d"}}>Belum ada jadwal aktif.</div>}
</section>}
{providerOrdersView==="history"&&<section style={{background:"#fff",border:"1px solid #e6e0d5",borderRadius:15,padding:14,marginBottom:13,color:"#26221d"}}>
 <h3 style={{fontSize:16,fontWeight:900,margin:"0 0 10px",color:"#263c4c"}}>Jadwal Ditutup</h3>
 {closedTravelListings.map((l:any)=>{
  return <div key={l.id} style={{padding:"11px 0",borderTop:"1px solid #eee8df"}}>
   <div style={{fontWeight:900,fontSize:14,lineHeight:1.35}}>{l.title}</div>
   <div style={{fontSize:12,color:"#8b8176",marginTop:4}}>{l.origin?l.origin+" → "+l.destination:l.city||"Rute Travel"}{l.category==="charter"&&l.charter_date?" · "+new Date(String(l.charter_date).slice(0,10)+"T00:00:00").toLocaleDateString("id-ID")+" · "+(l.charter_availability_mode==="specific_hours"?"Jam operasional "+String(l.charter_start_time||"").slice(0,5)+"–"+String(l.charter_end_time||"").slice(0,5):"24 Jam"):l.departure_at?" · "+new Date(l.departure_at).toLocaleString("id-ID"):""}</div>
   <div style={{fontSize:12,marginTop:7}}>Status: <b style={{color:"#8b8176"}}>Ditutup permanen</b> · Tidak dapat dibuka kembali</div>

  </div>;
 })}
 {closedTravelListings.length===0&&<div style={{fontSize:12,color:"#85796d"}}>Belum ada jadwal yang ditutup.</div>}
</section>}
{visibleTravelGroups.map(({key,members}:any)=>{
const isTerminal=(booking:any)=>["completed","rejected","cancelled","no_show"].includes(String(booking.status||""));
const totalSeats=members.reduce((sum:number,booking:any)=>sum+Math.max(1,Number(booking.quantity)||1),0);
const totalTrip=members.reduce((sum:number,booking:any)=>sum+Number(booking.total_amount||0),0);
const representative=members.find((booking:any)=>booking.payment_status==="paid")??members[0];
const departure=representative?.category==="charter"&&representative?.charter_date?new Date(String(representative.charter_date).slice(0,10)+"T00:00:00"):representative?.departure_at?new Date(representative.departure_at):null;
const departureTime=representative?.category==="charter"?String(representative?.requested_departure_time||"--:--"):departure?departure.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"--:--";
const tripStatus=String(representative?.schedule_trip_status||"boarding");
const eligiblePassengers=members.filter((booking:any)=>["paid","pending_verification"].includes(String(booking.payment_status))&&!isTerminal(booking));
const onboardPassengers=eligiblePassengers.filter((booking:any)=>booking.status==="picked_up");
const canStartTrip=tripStatus==="boarding"&&eligiblePassengers.length>0&&onboardPassengers.length===eligiblePassengers.length;
const statusLabel=tripStatus==="in_transit"?"DALAM PERJALANAN":tripStatus==="completed"?"PERJALANAN SELESAI":"TAHAP PENJEMPUTAN";
const expanded=!!expandedPassengerGroups[key];
const visibleMembers=expanded?members:members.slice(0,2);
return <section key={key} style={{background:"#fff",border:"1px solid #e6e0d5",borderRadius:15,padding:10,marginBottom:12,boxShadow:"0 3px 10px #38220e10",color:"#26221d"}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}><span style={{background:"#fff2c5",color:"#986026",padding:"4px 8px",borderRadius:16,fontWeight:900,fontSize:10}}>{representative?.category==="charter"?"CARTER":"JADWAL TETAP"}</span><span style={{background:tripStatus==="in_transit"?"#e1f4eb":"#fff2c5",color:tripStatus==="in_transit"?"#176b5e":"#986026",padding:"4px 8px",borderRadius:16,fontWeight:900,fontSize:10}}>{statusLabel}</span></div>
<div style={{display:"flex",alignItems:"flex-start",gap:5,marginTop:8}}><span style={{fontSize:17,color:"#a45b27",lineHeight:1}}>⌖</span><div style={{fontSize:15,fontWeight:900,lineHeight:1.25,color:"#25221e"}}>{representative?.origin||"Kota asal"} <span style={{color:"#8b7968"}}>→</span> {representative?.destination||"Kota tujuan"}</div></div>
<div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"4px 8px",paddingLeft:22,marginTop:5,color:"#8b8176",fontSize:11}}><span>▣ {departure?departure.toLocaleDateString("id-ID",{weekday:"short",day:"2-digit",month:"short",year:"numeric"}):"Jadwal belum ditentukan"}</span><span>◷ {departureTime}</span><span>· {members.length} pemesan · {totalSeats} kursi</span></div>
<div style={{height:1,background:"#eee8df",margin:"9px 0"}}/>
<div style={{fontSize:12,fontWeight:900,color:"#85796d",letterSpacing:.3,marginBottom:7}}>DAFTAR PENUMPANG ({totalSeats})</div>
<div style={{display:"grid",gap:8}}>
{visibleMembers.map((b:any,index:number)=>{
 const qty=Math.max(1,Number(b.quantity)||1);
 const phone=String(b.customer_phone||"").replace(/[^0-9+]/g,"");
 const contactEnabled=b.payment_status==="paid";
 const phoneEnabled=contactEnabled&&!["completed","rejected","cancelled","no_show"].includes(String(b.status||"").toLowerCase());
 const arrivalAt=b.pickup_arrived_at?new Date(b.pickup_arrived_at).getTime():0;
 const waitEndsAt=arrivalAt?arrivalAt+5*60*1000:0;
 const waitRemaining=waitEndsAt?Math.max(0,Math.ceil((waitEndsAt-Date.now())/1000)):300;
 const waitLabel=Math.floor(waitRemaining/60)+":"+String(waitRemaining%60).padStart(2,"0");
 return <div key={b.id} style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap",padding:"7px 0",borderBottom:index===visibleMembers.length-1?"none":"1px solid #eee8df"}}>
  <div style={{fontSize:12,color:"#8e8174",alignSelf:"flex-start",paddingTop:2,minWidth:17}}>{index+1}.</div>
  <div style={{flex:1,minWidth:105}}>
   <div style={{fontSize:15,fontWeight:800,color:"#27231f"}}>{b.customer_name||"Penumpang"}</div>
   <div style={{fontSize:12,color:"#8b8176",marginTop:3}}>{qty===1?"Kursi 1":qty+" kursi"} <span style={{margin:"0 5px"}}>·</span><b style={{color:"#29241f"}}>{money(Number(b.total_amount||0))}</b></div>
   {b.category==="charter"&&b.requested_departure_time&&<div style={{fontSize:10,color:"#526b7a",fontWeight:700,marginTop:4}}>Jam keberangkatan penumpang: {b.requested_departure_time}</div>}
   {b.status==="pending"&&b.payment_status!=="paid"&&<div style={{fontSize:10,color:"#927b5b",fontWeight:700,marginTop:4}}>Menunggu verifikasi pembayaran admin.</div>}
   {b.status==="pickup_started"&&<div style={{fontSize:10,color:"#607487",fontWeight:700,marginTop:4}}>Mitra sedang menuju titik jemput penumpang ini.</div>}
   {b.status==="pickup_arrived"&&<div style={{fontSize:10,color:"#946200",fontWeight:700,marginTop:4}}>{waitRemaining>0?"Mitra tiba. Waktu tunggu 5 menit: "+waitLabel:"Masa tunggu 5 menit selesai. Penumpang dapat ditandai tidak hadir bila belum datang."}</div>}
   {b.status==="picked_up"&&<div style={{fontSize:10,color:"#176b5e",fontWeight:700,marginTop:4}}>Sudah dijemput. Menunggu semua penumpang aktif naik kendaraan.</div>}
   {b.status==="no_show"&&<div style={{fontSize:10,color:"#a43c33",fontWeight:700,marginTop:4}}>Penumpang tidak hadir setelah masa tunggu 5 menit. Kursi sudah dilepas.</div>}
   {b.status==="in_transit"&&<div style={{fontSize:10,color:"#176b5e",fontWeight:700,marginTop:4}}>Dalam perjalanan menuju titik antar penumpang ini.</div>}
   {b.status==="awaiting_customer_confirmation"&&<div style={{fontSize:10,color:"#285b8e",fontWeight:700,marginTop:4}}>Menunggu konfirmasi perjalanan selesai dari penumpang.</div>}
   {b.status==="issue_reported"&&<div style={{fontSize:10,color:"#a43c33",fontWeight:700,marginTop:4}}>Penumpang melaporkan masalah. Admin sedang meninjau.</div>}
   {b.status==="completed"&&<div style={{fontSize:10,color:"#176b5e",fontWeight:700,marginTop:4}}>Pengantaran selesai dan dikonfirmasi penumpang.</div>}
  </div>
  <div style={{display:"flex",alignItems:"center",gap:5,marginLeft:"auto"}}>
   <button type="button" aria-label="Chat dengan penumpang" title={contactEnabled?"Chat dengan penumpang":"Chat aktif setelah pembayaran diverifikasi admin"} disabled={!contactEnabled} onClick={()=>openTravelChat(Number(b.id))} style={{width:36,height:36,border:0,borderRadius:"50%",background:contactEnabled?"#fff7dc":"#eef1f3",color:contactEnabled?"#a45b27":"#a0a8b4",display:"grid",placeItems:"center",cursor:contactEnabled?"pointer":"not-allowed"}}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/></svg></button>
   {phoneEnabled&&phone?<a aria-label="Telepon penumpang" href={"tel:"+phone} title="Buka aplikasi telepon" style={{width:36,height:36,borderRadius:"50%",background:"#e9f8f1",color:"#178568",display:"grid",placeItems:"center",textDecoration:"none"}}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2.1z"/></svg></a>:<span title={["completed","rejected","cancelled","no_show"].includes(String(b.status||"").toLowerCase())?"Telepon tidak aktif karena pesanan sudah masuk Riwayat Order":contactEnabled?"Nomor telepon tidak tersedia":"Telepon aktif setelah pembayaran diverifikasi admin"} style={{width:36,height:36,borderRadius:"50%",background:"#eef1f3",color:"#a0a8b4",display:"grid",placeItems:"center"}}>☎</span>}
   <button type="button" aria-label={"Lihat peta jemput dan antar "+(b.customer_name||"penumpang")} title={contactEnabled?"Lihat peta titik jemput dan antar":"Peta aktif setelah pembayaran diverifikasi admin"} disabled={!contactEnabled} onClick={()=>{if(contactEnabled)setPassengerMapBooking(b);}} style={{width:36,height:36,border:0,borderRadius:"50%",background:contactEnabled?"#edf4ff":"#eef1f3",color:contactEnabled?"#2459b5":"#a0a8b4",display:"grid",placeItems:"center",cursor:contactEnabled?"pointer":"not-allowed"}}><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20.2 10.2c0 5.3-8.2 11.1-8.2 11.1S3.8 15.5 3.8 10.2a8.2 8.2 0 1 1 16.4 0Z"/><circle cx="12" cy="10" r="2.5"/></svg></button>
  </div>
  {providerOrdersView==="active"&&b.status==="pending"&&b.payment_status==="paid"&&<div style={{display:"flex",gap:6,width:"100%",justifyContent:"flex-end"}}><button type="button" onClick={()=>changeStatus(Number(b.id),"accepted")} style={{...btn,background:"linear-gradient(120deg,#b76b30,#96501f)",borderRadius:22,padding:"7px 12px",fontSize:11,boxShadow:"none"}}>Terima Pesanan</button><button type="button" onClick={()=>changeStatus(Number(b.id),"rejected")} style={{...btn,background:"#b63c35",borderRadius:22,padding:"7px 12px",fontSize:11,boxShadow:"none"}}>Tolak</button></div>}
  {providerOrdersView==="active"&&b.status==="accepted"&&tripStatus==="boarding"&&<div style={{width:"100%",display:"flex",justifyContent:"flex-end"}}><button type="button" onClick={()=>changeStatus(Number(b.id),"pickup_started")} style={{...btn,background:"linear-gradient(120deg,#b76b30,#96501f)",borderRadius:22,padding:"8px 14px",fontSize:11,boxShadow:"none"}}>Mulai Jemput</button></div>}
  {providerOrdersView==="active"&&b.status==="pickup_started"&&<div style={{width:"100%",display:"flex",justifyContent:"flex-end"}}><button type="button" onClick={()=>changeStatus(Number(b.id),"pickup_arrived")} style={{...btn,background:"linear-gradient(120deg,#b76b30,#96501f)",borderRadius:22,padding:"8px 14px",fontSize:11,boxShadow:"none"}}>Sudah Tiba di Titik Jemput</button></div>}
  {providerOrdersView==="active"&&b.status==="pickup_arrived"&&<div style={{width:"100%",display:"flex",gap:7,flexWrap:"wrap",justifyContent:"flex-end"}}>
   <button type="button" onClick={()=>changeStatus(Number(b.id),"picked_up")} style={{...btn,background:"linear-gradient(120deg,#168b78,#116b62)",borderRadius:22,padding:"8px 14px",fontSize:11,boxShadow:"none"}}>Sudah Dijemput</button>
   {waitEndsAt>0&&waitRemaining===0&&<button type="button" onClick={()=>{if(window.confirm("Tandai penumpang ini tidak hadir setelah menunggu 5 menit? Kursi akan dilepas dari jadwal."))changeStatus(Number(b.id),"no_show");}} style={{...btn,background:"#a43c33",borderRadius:22,padding:"8px 14px",fontSize:11,boxShadow:"none"}}>Penumpang Tidak Hadir</button>}
  </div>}
  {providerOrdersView==="active"&&b.status==="in_transit"&&tripStatus==="in_transit"&&<div style={{width:"100%",display:"flex",justifyContent:"flex-end"}}><button type="button" onClick={()=>changeStatus(Number(b.id),"awaiting_customer_confirmation")} style={{...btn,background:"linear-gradient(120deg,#b76b30,#96501f)",borderRadius:22,padding:"8px 14px",fontSize:11,boxShadow:"none"}}>Selesaikan Pengantaran</button></div>}
 </div>;
})}
</div>
{members.length>2&&<button type="button" onClick={()=>setExpandedPassengerGroups((previous:any)=>({...previous,[key]:!previous[key]}))} style={{width:"100%",marginTop:8,padding:"10px 12px",border:0,borderRadius:12,background:"#f5f0e8",color:"#87572e",fontSize:12,fontWeight:900,cursor:"pointer"}}>{expanded?"Tampilkan ringkasan":"Lihat semua penumpang ("+members.length+")"}</button>}
<div style={{height:1,background:"#eee8df",margin:"10px 0"}}/>
<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,fontSize:13,color:"#8b8176"}}><span>Total trip</span><b style={{fontSize:16,color:"#27231f"}}>{money(totalTrip)}</b></div>
{providerOrdersView==="active"&&tripStatus==="boarding"&&eligiblePassengers.length>0&&<div style={{marginTop:10,padding:11,borderRadius:12,background:"#f5f8fa",border:"1px solid #e2eaf0"}}>
 <div style={{fontSize:12,fontWeight:900,color:"#315366"}}>PROGRES PENJEMPUTAN</div>
 <div style={{fontSize:13,color:"#315366",marginTop:4}}>{onboardPassengers.length} dari {eligiblePassengers.length} pesanan aktif sudah dijemput</div>
 {canStartTrip?<button type="button" onClick={()=>startScheduledTrip(Number(representative?.listing_id||key))} style={{...btn,width:"100%",marginTop:10,background:"linear-gradient(120deg,#168b78,#116b62)",borderRadius:30,padding:"11px 9px",fontSize:13,boxShadow:"none"}}>Mulai Perjalanan ke Kota Tujuan</button>:<div style={{fontSize:11,color:"#8a5c0a",fontWeight:700,marginTop:7}}>Jemput seluruh penumpang aktif terlebih dahulu. Tombol keberangkatan akan aktif setelah semuanya naik.</div>}
</div>}
{providerOrdersView==="active"&&(tripStatus==="in_transit"||members.some((booking:any)=>booking.status==="awaiting_customer_confirmation"))&&<div style={{marginTop:10,padding:11,borderRadius:12,background:"#eaf4ff",color:"#285b8e",fontSize:12,fontWeight:800,textAlign:"center"}}>{members.some((booking:any)=>booking.status==="awaiting_customer_confirmation")?"Menunggu konfirmasi perjalanan selesai dari penumpang.":"Perjalanan bersama sudah dimulai. Selesaikan pengantaran setiap penumpang melalui tombol pada baris masing-masing."}</div>}
{providerOrdersView==="active"&&members.some((booking:any)=>booking.status==="issue_reported")&&<div style={{marginTop:9,padding:10,borderRadius:10,background:"#fff0ef",color:"#a43c33",fontSize:12,fontWeight:800,textAlign:"center"}}>Ada penumpang yang melaporkan masalah. Admin sedang meninjau laporan tersebut.</div>}
</section>;
})}{visibleTravelGroups.length===0&&(providerOrdersView==="active"||closedTravelListings.length===0)&&<div style={{padding:"56px 24px",textAlign:"center",color:"#9aa5b4"}}><div style={{fontSize:52,marginBottom:12}}>📋</div><div style={{fontSize:15,fontWeight:700,color:"#1a2a3a",marginBottom:6}}>{providerOrdersView==="active"?"Belum ada order aktif":"Belum ada riwayat order"}</div><div style={{fontSize:13,color:"#9aa5b4"}}>{providerOrdersView==="active"?"Pesanan Travel akan muncul di sini saat penumpang berhasil memesan.":"Pesanan yang selesai, ditolak, dibatalkan, atau no-show akan tersimpan di sini."}</div></div>}
</section>}
{(travelPartner||!partnerOnly)&&tab==="chat"&&<section style={{background:"transparent",border:0,boxShadow:"none",padding:0,margin:0}}>
 <h2 style={{margin:"0 0 16px",fontSize:22,fontWeight:800,color:"#1a2a3a",lineHeight:1.25}}>Chat</h2>
 <div style={{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"}}>
  {([{id:"active",label:"Chat Aktif",count:(travelPartner?providerBookings:mine).filter((b:any)=>!["completed","rejected","cancelled","no_show"].includes(String(b.status||"").toLowerCase())).length},{id:"history",label:"Riwayat Chat",count:(travelPartner?providerBookings:mine).filter((b:any)=>["completed","rejected","cancelled","no_show"].includes(String(b.status||"").toLowerCase())).length}] as const).map(item=><button key={item.id} type="button" onClick={()=>{setTravelChatSubTab(item.id);setChatBookingId(null);setTravelChatCollapsed(false);setTravelMessages([]);setTravelChatDraft("");}} style={{display:"flex",alignItems:"center",gap:6,padding:"8px 18px",borderRadius:24,border:travelChatSubTab===item.id?"none":"1.5px solid #d0dce8",background:travelChatSubTab===item.id?"#1a3a5c":"#fff",color:travelChatSubTab===item.id?"#fff":"#7a8a9a",fontSize:13,fontWeight:travelChatSubTab===item.id?700:500,cursor:"pointer"}}>
   {item.label}<span style={{minWidth:20,height:20,borderRadius:10,padding:"0 5px",display:"grid",placeItems:"center",background:travelChatSubTab===item.id?"rgba(255,255,255,.25)":"#e8f0f8",color:travelChatSubTab===item.id?"#fff":"#4a5a6a",fontSize:11,fontWeight:700}}>{item.count}</span>
  </button>)}
 </div>
 
 <div style={{display:"grid",gap:0,background:((travelPartner?providerBookings:mine).filter((b:any)=>travelChatSubTab==="active"?!["completed","rejected","cancelled","no_show"].includes(String(b.status)):["completed","rejected","cancelled","no_show"].includes(String(b.status)))).length===0?"transparent":"#fff",border:((travelPartner?providerBookings:mine).filter((b:any)=>travelChatSubTab==="active"?!["completed","rejected","cancelled","no_show"].includes(String(b.status)):["completed","rejected","cancelled","no_show"].includes(String(b.status)))).length===0?"none":"1px solid #e7edf1",borderRadius:((travelPartner?providerBookings:mine).filter((b:any)=>travelChatSubTab==="active"?!["completed","rejected","cancelled","no_show"].includes(String(b.status)):["completed","rejected","cancelled","no_show"].includes(String(b.status)))).length===0?0:17,overflow:"hidden"}}>
  {((travelPartner?providerBookings:mine).filter((b:any)=>travelChatSubTab==="active"?!["completed","rejected","cancelled","no_show"].includes(String(b.status)):["completed","rejected","cancelled","no_show"].includes(String(b.status)))).length===0
   ?<div style={{padding:"56px 24px",textAlign:"center",color:"#9aa5b4"}}><div style={{fontSize:52,marginBottom:12}}>{travelChatSubTab==="active"?"💬":"🗂️"}</div><div style={{fontSize:15,fontWeight:700,color:"#1a2a3a",marginBottom:6}}>{travelChatSubTab==="active"?"Tidak ada chat aktif":"Belum ada riwayat chat"}</div><div style={{fontSize:13,color:"#9aa5b4"}}>{travelChatSubTab==="active"?"Chat aktif muncul setelah pesanan Travel berhasil dibuat.":"Percakapan yang sudah selesai, ditolak, dibatalkan, atau no-show tersimpan di sini."}</div></div>
   :(travelPartner?providerBookings:mine).filter((b:any)=>travelChatSubTab==="active"?!["completed","rejected","cancelled","no_show"].includes(String(b.status)):["completed","rejected","cancelled","no_show"].includes(String(b.status))).map((b:any,index:number)=>{
    const isSelected=Number(chatBookingId)===Number(b.id);
    const chatEnabled=b.payment_status==="paid";
    const counterpart=travelPartner?(b.customer_name||"Penumpang"):(b.provider_name||"Mitra Travel");
    const date=b.category==="charter"&&b.charter_date?new Date(String(b.charter_date).slice(0,10)+"T00:00:00"):b.departure_at?new Date(b.departure_at):b.created_at?new Date(b.created_at):null;
    const chatDepartureTime=b.category==="charter"?String(b.requested_departure_time||"--:--"):date?date.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):"";
    const subline=(b.origin&&b.destination?b.origin+" → "+b.destination:b.title||"Perjalanan Travel")+(date?" · "+date.toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric"})+" · "+chatDepartureTime+" WIB":"");
    return <div key={b.id} style={{width:"100%",minWidth:0,boxSizing:"border-box",borderBottom:index===0?"none":"1px solid #f0f4f8"}}>
     <div style={{display:"flex",alignItems:"stretch",width:"100%",minWidth:0,boxSizing:"border-box",background:"transparent"}}>
      <button type="button" disabled={!chatEnabled} onClick={()=>{if(!chatEnabled)return;if(isSelected){setTravelChatCollapsed(value=>!value);}else void openTravelChat(Number(b.id));}} style={{flex:"1 1 0%",minWidth:0,maxWidth:"100%",boxSizing:"border-box",padding:"14px 8px 14px 16px",border:0,background:"transparent",display:"flex",alignItems:"center",gap:12,textAlign:"left",cursor:chatEnabled?"pointer":"not-allowed",opacity:chatEnabled?1:.78}}>
       <div style={{width:48,height:48,borderRadius:15,background:"#eaf3f1",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,fontWeight:900,color:"#1a7a6a",flex:"0 0 48px",overflow:"hidden"}}>
        {travelPartner
          ? (b.customer_profile_photo
            ? <img src={b.customer_profile_photo} alt={"Foto penumpang "+counterpart} style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} onError={event=>{event.currentTarget.style.display="none";}} />
            : <span>{String(counterpart).trim().charAt(0).toUpperCase()||"P"}</span>)
          : (b.driver_photo_url||b.provider_profile_photo
            ? <img src={b.driver_photo_url||b.provider_profile_photo} alt={"Foto mitra "+counterpart} style={{width:"100%",height:"100%",objectFit:"cover",display:"block"}} />
            : <span>{String(counterpart).trim().charAt(0).toUpperCase()||"M"}</span>)}
       </div>
       <div style={{flex:"1 1 0%",minWidth:0,maxWidth:"100%",overflow:"hidden"}}>
        <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap",minWidth:0}}>
         <span style={{fontSize:14,fontWeight:800,color:"#1a2a3a"}}>{counterpart}</span>
         <span style={{fontSize:10,background:!chatEnabled?"#eef1f3":travelChatReadOnly?"#eef2f5":"#e5f5ef",color:!chatEnabled?"#77848c":travelChatReadOnly?"#667788":"#1a7a6a",borderRadius:10,padding:"2px 8px",fontWeight:800}}>{!chatEnabled?"Menunggu Verifikasi":travelChatReadOnly&&isSelected?"Riwayat":travelChatSubTab==="history"?"Riwayat":"Aktif"}</span>
        </div>
        <div style={{display:"block",width:"100%",maxWidth:"100%",minWidth:0,fontSize:12,color:"#7a8a9a",marginTop:3,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{subline}</div>
        {b.last_message&&<div style={{fontSize:11,color:"#9aa5b4",marginTop:2,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{b.last_message}</div>}
       </div>
      </button>
      <button type="button" disabled={!chatEnabled} aria-label={isSelected&&!travelChatCollapsed?"Tutup percakapan":"Buka percakapan"} aria-expanded={isSelected&&!travelChatCollapsed} onClick={event=>{event.stopPropagation();if(!chatEnabled)return;if(!isSelected){void openTravelChat(Number(b.id));return;}setTravelChatCollapsed(value=>!value);}} style={{flex:"0 0 54px",width:54,minWidth:54,border:0,background:"transparent",display:"grid",placeItems:"center",padding:0,color:chatEnabled?"#1a7a6a":"#a0aab4",fontSize:18,fontWeight:900,cursor:chatEnabled?"pointer":"not-allowed",touchAction:"manipulation"}}>
       {isSelected&&!travelChatCollapsed?"▲":"▼"}
      </button>
     </div>
     {isSelected&&chatEnabled&&!travelChatCollapsed&&<div style={{borderTop:"1px solid #f0f4f8",background:"#fff",width:"100%",minWidth:0,boxSizing:"border-box",overflow:"hidden"}}>
      <div style={{height:320,boxSizing:"border-box",width:"100%",minWidth:0,overflowY:"auto",overflowX:"hidden",padding:"12px 14px",display:"flex",flexDirection:"column",gap:8,background:"#f8fafc"}}>
       {travelMessages.map(m=>{
        const isMe=m.sender_role===(travelPartner?"mitra":"pengguna");
        return <div key={m.id} style={{display:"flex",flexDirection:"column",alignItems:isMe?"flex-end":"flex-start",gap:2}}>
         <span style={{fontSize:10,fontWeight:600,color:"#7a8a9a"}}>{isMe?"Anda":(m.sender_name||(travelPartner?"Penumpang":"Mitra Travel"))}</span>
         <div style={{maxWidth:"78%",padding:travelChatReadOnly?"8px 12px":"9px 13px",borderRadius:isMe?"12px 4px 12px 12px":"4px 12px 12px 12px",background:isMe?"#1a7a6a":"#eef1f5",color:isMe?"#fff":"#1a2a3a",fontSize:travelChatReadOnly?12:13,lineHeight:1.45,whiteSpace:"pre-wrap",boxShadow:"0 1px 3px rgba(0,0,0,0.08)"}}>{m.message}</div>
         <span style={{fontSize:10,color:"#b0bec5"}}>{m.created_at?new Date(m.created_at).toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"}):""}</span>
        </div>;
       })}
       {!travelMessages.length&&<div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:"#b0bec5",fontSize:13}}>Belum ada pesan</div>}
      </div>
      {travelChatReadOnly?<div style={{padding:"10px 14px 14px",borderTop:"1px solid #f0f4f8",background:"#f3f6f8",fontSize:12,color:"#667788",fontWeight:700,textAlign:"center",lineHeight:1.4,width:"100%",boxSizing:"border-box"}}>Pesanan sudah selesai atau tidak aktif. Riwayat chat hanya dapat dibaca.</div>:<div style={{padding:"10px 12px",borderTop:"1px solid #f0f4f8",display:"flex",gap:8}}>
       <input value={travelChatDraft} onChange={e=>setTravelChatDraft(e.target.value)} onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&(e.preventDefault(),sendTravelChat())} placeholder="Tulis pesan..." style={{flex:1,padding:"10px 14px",borderRadius:20,border:"1.5px solid #e0e8f0",outline:"none",fontSize:13,background:"#f8fafc"}}/>
       <button type="button" onClick={sendTravelChat} disabled={!travelChatDraft.trim()||chatSending} style={{width:38,height:38,borderRadius:12,border:"none",background:travelChatDraft.trim()?"linear-gradient(135deg, #1a7a6a, #1a3a5c)":"#e0e8f0",color:"#fff",fontSize:14,cursor:travelChatDraft.trim()?"pointer":"default",display:"flex",alignItems:"center",justifyContent:"center"}}>➤</button>
      </div>}
     </div>}
     {isSelected&&!chatEnabled&&<div style={{padding:"12px 14px",borderTop:"1px solid #f0f4f8",background:"#eef1f3",fontSize:12,color:"#77848c",fontWeight:700,textAlign:"center"}}>Chat dan telepon aktif setelah admin memverifikasi pembayaran.</div>}
    </div>;
   })}
 </div>

</section>}
 {rentalOnly&&partnerOnly&&tab==="profile"&&<DashboardMitra initialTab="akun" hideBottomNav />}
 {travelPartner&&tab==="profile"&&<>
<DashboardMitra initialTab="akun" hideBottomNav />
<section style={{...card,marginTop:16}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:8}}><div><h2 style={{fontSize:19,fontWeight:900,margin:0,color:"#163247"}}>🚐 Kendaraan Saya</h2><p style={{fontSize:12,color:"#718394",margin:"5px 0 0"}}>Kendaraan awal pendaftaran tetap tersimpan. Anda dapat menambahkan kendaraan lain.</p></div><span style={{fontSize:11,fontWeight:800,color:"#168b78"}}>{(initialTravelVehicle?1:0)+providerVehicles.length} unit</span></div>
{initialTravelVehicle&&<div style={{border:"1px solid #dce9ed",borderRadius:16,padding:12,marginTop:14,background:"#f7fbfc"}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:9}}><b style={{fontSize:13,color:"#163247"}}>Kendaraan Awal Pendaftaran</b><span style={{background:"#e5f5ef",color:"#168b78",padding:"4px 8px",borderRadius:20,fontSize:10,fontWeight:800}}>Terdaftar</span></div>
{initialTravelVehicle.vehicle_photo_url?<img src={initialTravelVehicle.vehicle_photo_url} alt="Foto kendaraan awal saat pendaftaran" style={{width:"100%",height:170,objectFit:"cover",borderRadius:12,marginBottom:10}}/>:<div style={{padding:18,background:"#eaf1f4",borderRadius:12,textAlign:"center",marginBottom:10,color:"#718394",fontSize:12}}>Foto kendaraan awal tidak tersedia</div>}
<div style={{fontSize:13,fontWeight:800,color:"#163247"}}>{initialTravelVehicle.vehicle_brand||"Kendaraan"} {initialTravelVehicle.vehicle_model||""}</div><div style={{fontSize:12,color:"#607487",marginTop:3}}>{initialTravelVehicle.vehicle_type||"Jenis kendaraan"} · Plat nomor <b>{initialTravelVehicle.plate_number||"Belum tercatat"}</b></div><div style={{fontSize:11,color:initialTravelVehicle.has_stnk?"#168b78":"#b45309",marginTop:7}}>STNK: {initialTravelVehicle.has_stnk?"Tersimpan saat pendaftaran":"Belum tercatat di data pendaftaran"}</div>
</div>}
{providerVehicles.filter((v:any)=>v.status==="approved").map((v:any)=><div key={v.id} style={{border:"1px solid #dce9ed",borderRadius:16,padding:12,marginTop:12,background:"#fff"}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:9}}><b style={{fontSize:13,color:"#163247"}}>{v.vehicle_brand} {v.vehicle_model}</b><span style={{background:"#e5f5ef",color:"#168b78",padding:"4px 8px",borderRadius:20,fontSize:10,fontWeight:800}}>Disetujui admin</span></div>
{v.vehicle_photo_url&&<img src={v.vehicle_photo_url} alt={"Foto depan kendaraan "+v.plate_number} style={{width:"100%",height:170,objectFit:"cover",borderRadius:12,marginBottom:10}}/>}
<div style={{fontSize:12,color:"#607487"}}>{v.vehicle_type==="car"?"Mobil":v.vehicle_type==="motorcycle"?"Motor":v.vehicle_type} {v.vehicle_color?"· "+v.vehicle_color:""} · Plat nomor <b>{v.plate_number}</b></div><div style={{fontSize:11,color:"#168b78",marginTop:7}}>STNK: Tersimpan dan diverifikasi</div>
</div>)}
{providerVehicles.some((v:any)=>v.status!=="approved")&&<div style={{marginTop:16,paddingTop:14,borderTop:"1px solid #edf2f4"}}><b style={{fontSize:13,color:"#163247"}}>Status Pengajuan Kendaraan</b>
{providerVehicles.filter((v:any)=>v.status!=="approved").map((v:any)=><div key={v.id} style={{padding:12,borderRadius:13,background:"#f8fafb",border:"1px solid #e3ebef",marginTop:9}}><div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><b style={{fontSize:12,color:"#263e52"}}>{v.vehicle_brand} {v.vehicle_model} · {v.plate_number}</b><span style={{fontSize:10,fontWeight:800,padding:"4px 8px",borderRadius:20,background:v.status==="pending"?"#fff4d6":"#feecec",color:v.status==="pending"?"#946200":"#b42318"}}>{v.status==="pending"?"Menunggu Verifikasi Admin":"Ditolak Admin"}</span></div>{v.status==="pending"?<div style={{fontSize:11,color:"#718394",marginTop:5}}>Kendaraan belum ditambahkan ke daftar kendaraan aktif sampai admin menyetujuinya.</div>:<div style={{fontSize:11,color:"#b42318",marginTop:5}}>Catatan admin: {v.review_note||"Pengajuan belum memenuhi persyaratan."}</div>}</div>)}
</div>}
{!initialTravelVehicle&&!providerVehicles.length&&<div style={{padding:16,textAlign:"center",background:"#f7fafb",borderRadius:13,color:"#718394",fontSize:12,marginTop:12}}>Belum ada kendaraan yang tercatat.</div>}
{!initialTravelVehicle&&!providerVehicles.length&&<div style={{padding:16,textAlign:"center",background:"#f7fafb",borderRadius:13,color:"#718394",fontSize:12,marginTop:12}}>Belum ada kendaraan yang tercatat.</div>}
<button type="button" onClick={()=>setShowVehicleForm(v=>!v)} style={{...btn,width:"100%",marginTop:14,background:showVehicleForm?"#e8f1f3":"linear-gradient(135deg,#168b78,#116b62)",color:showVehicleForm?"#315366":"#fff",boxShadow:showVehicleForm?"none":btn.boxShadow}}>{showVehicleForm?"Tutup formulir":"＋ Tambah Kendaraan"}</button>
{showVehicleForm&&<form onSubmit={submitNewTravelVehicle} style={{marginTop:16,paddingTop:14,borderTop:"1px solid #edf2f4"}}>
<h3 style={{fontSize:15,fontWeight:900,color:"#163247",margin:"0 0 12px"}}>Data Kendaraan Baru</h3>
<label style={{display:"block",fontSize:12,fontWeight:700,color:"#415466"}}>Jenis kendaraan<select value={newVehicleForm.vehicleType} onChange={e=>setNewVehicleForm({...newVehicleForm,vehicleType:e.target.value})} style={input}><option value="car">Mobil</option><option value="motorcycle">Motor</option></select></label>
{[["vehicleBrand","Merek kendaraan","Contoh: Toyota"],["vehicleModel","Model kendaraan","Contoh: Avanza"],["vehicleColor","Warna kendaraan","Contoh: Hitam"],["plateNumber","Nomor polisi","Contoh: KT 1234 XX"]].map(([key,label,placeholder])=><label key={key} style={{display:"block",fontSize:12,fontWeight:700,color:"#415466"}}>{label}{key!=="vehicleColor"?" *":""}<input required={key!=="vehicleColor"} value={newVehicleForm[key]} onChange={e=>setNewVehicleForm({...newVehicleForm,[key]:e.target.value})} placeholder={placeholder} style={input}/></label>)}
<div style={{marginTop:8,marginBottom:16}}>
<div style={{fontSize:12,fontWeight:800,color:"#415466",marginBottom:7}}>Foto kendaraan tampak depan *</div>
<div style={{fontSize:11,color:"#718394",marginBottom:9}}>Ambil foto dari depan kendaraan. Pastikan seluruh bagian depan dan plat nomor terlihat jelas.</div>
<label style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,minHeight:132,padding:14,border:"2px dashed #83b7ad",borderRadius:16,background:newVehiclePhoto?"#effaf6":"#f7fbfc",boxSizing:"border-box",cursor:"pointer",textAlign:"center"}}>
{newVehiclePhoto?<><span style={{fontSize:28}}>✅</span><span style={{fontSize:12,fontWeight:800,color:"#168b78"}}>Foto kendaraan dipilih</span><span style={{fontSize:11,color:"#607487",overflowWrap:"anywhere"}}>{newVehiclePhoto.name}</span></>:<><span style={{fontSize:32}}>📷</span><span style={{fontSize:13,fontWeight:800,color:"#315366"}}>Ketuk untuk upload foto kendaraan</span><span style={{fontSize:11,color:"#718394"}}>Pilih dari galeri atau ambil foto</span></>}
<input required type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setNewVehiclePhoto(e.target.files?.[0]??null)} style={{position:"absolute",width:1,height:1,opacity:0,pointerEvents:"none"}}/>
</label>
</div>
<div style={{marginBottom:16}}>
<div style={{fontSize:12,fontWeight:800,color:"#415466",marginBottom:7}}>STNK kendaraan *</div>
<div style={{fontSize:11,color:"#718394",marginBottom:9}}>Pilih foto, scan, atau file PDF STNK kendaraan yang masih berlaku.</div>
<label style={{display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:8,minHeight:132,padding:14,border:"2px dashed #83b7ad",borderRadius:16,background:newVehicleStnk?"#effaf6":"#f7fbfc",boxSizing:"border-box",cursor:"pointer",textAlign:"center"}}>
{newVehicleStnk?<><span style={{fontSize:28}}>✅</span><span style={{fontSize:13,fontWeight:800,color:"#168b78"}}>Dokumen STNK dipilih</span><span style={{fontSize:11,color:"#607487",overflowWrap:"anywhere"}}>{newVehicleStnk.name}</span></>:<><span style={{fontSize:32}}>📄</span><span style={{fontSize:13,fontWeight:800,color:"#315366"}}>Ketuk untuk upload STNK</span><span style={{fontSize:11,color:"#718394"}}>Foto / scan / PDF</span></>}
<input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>setNewVehicleStnk(e.target.files?.[0]??null)} style={{position:"absolute",width:1,height:1,opacity:0,pointerEvents:"none"}}/>
</label>
</div>
<div style={{fontSize:11,color:"#718394",marginBottom:12}}>STNK disimpan sebagai dokumen verifikasi dan tidak ditampilkan kepada penumpang.</div>
<button disabled={vehicleSaving||!newVehiclePhoto||!newVehicleStnk} style={{...btn,width:"100%",opacity:vehicleSaving||!newVehiclePhoto||!newVehicleStnk?0.55:1}}>{vehicleSaving?"Menyimpan kendaraan...":"Simpan Kendaraan"}</button>
</form>}
</section>
</>}
  {(travelPartner||(rentalOnly&&partnerOnly))&&<nav style={{position:"fixed",bottom:0,left:0,right:0,zIndex:1000,display:"grid",gridTemplateColumns:travelPartner?"repeat(4,1fr)":"repeat(2,1fr)",background:"#ffffff",borderTop:"1px solid #e3ebef",boxShadow:"0 -8px 24px #102b4610",padding:"8px 8px calc(8px + env(safe-area-inset-bottom))"}}>{(travelPartner?[{id:"home",label:"Beranda",icon:"🏠"},{id:"orders",label:"Pesanan",icon:"📋"},{id:"chat",label:"Chat",icon:"💬"},{id:"profile",label:"Akun",icon:"👤"}]:[{id:"provider",label:"Kelola Rental",icon:"🚙"},{id:"profile",label:"Akun",icon:"👤"}]).map(item=><button key={item.id} onClick={()=>setTab(item.id)} style={{border:0,background:"transparent",color:tab===item.id?"#1a7a6a":"#9aa5b4",display:"grid",justifyItems:"center",gap:5,padding:"7px 2px 9px",fontWeight:tab===item.id?800:500}}><span style={{fontSize:25,lineHeight:1}}>{item.icon}</span><span style={{fontSize:12}}>{item.label}</span></button>)}</nav>}</main></div>;
}
