export const THEME_KEY = "traza:tema";
export const PRESENTATION_KEY = "traza:presentacion";

/** Se ejecuta antes de pintar para que no parpadee el tema equivocado. */
export const SETTINGS_SCRIPT = `(function(){var d=document.documentElement,t=null,p=null;try{t=localStorage.getItem("${THEME_KEY}");p=localStorage.getItem("${PRESENTATION_KEY}")}catch(e){}
if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
d.dataset.theme=t;d.dataset.presentacion=p==="si"?"si":"no"})()`;
