#target photoshop
(function(){
var source=app.documents.getByName('invitation-0001.psd');
var folder=new Folder('/Users/suryakaliyaperumal/Desktop/Product SAAS/vizha-invite/vizha-premium/design-assets/source/invitation-0001');
var units=app.preferences.rulerUnits, dialogs=app.displayDialogs;
app.preferences.rulerUnits=Units.PIXELS;app.displayDialogs=DialogModes.NO;
function json(v){if(v===null)return 'null';if(typeof v==='string')return '"'+v.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\r/g,'\\n').replace(/\n/g,'\\n').replace(/\t/g,'\\t')+'"';if(typeof v==='number'||typeof v==='boolean')return String(v);var a=[];if(v instanceof Array){for(var i=0;i<v.length;i++)a.push(json(v[i]));return '['+a.join(',')+']';}for(var k in v)if(v.hasOwnProperty(k)&&v[k]!==undefined)a.push(json(k)+':'+json(v[k]));return '{'+a.join(',')+'}';}
function box(l){var b=l.bounds;return[b[0].as('px'),b[1].as('px'),b[2].as('px'),b[3].as('px')];}
var result={source:'invitation-0001.psd',resolution:source.resolution,pages:[]};
try{
 var boards=[];for(var b=0;b<source.layers.length;b++)boards.push(source.layers[b]);boards.reverse();
 for(var p=0;p<boards.length;p++){
  app.activeDocument=source;
  var board=boards[p],ref=new ActionReference(),s=stringIDToTypeID;ref.putIdentifier(s('layer'),board.id);
  var rect=executeActionGet(ref).getObjectValue(s('artboard')).getObjectValue(s('artboardRect'));
  var left=rect.getDouble(s('left')),top=rect.getDouble(s('top'));
  var page={name:board.name,width:rect.getDouble(s('right'))-left,height:rect.getDouble(s('bottom'))-top,layers:[]};
  function walk(parent,opacity,visible){
   for(var i=parent.layers.length-1;i>=0;i--){
    var l=parent.layers[i],op=opacity*l.opacity/100,vis=visible&&l.visible;
    if(l.typename==='LayerSet'){walk(l,op,vis);continue;}
    var bounds=box(l),id='p'+(p+1)+'-layer-'+page.layers.length;
    var entry={id:id,label:l.name,x:bounds[0]-left,y:bounds[1]-top,w:bounds[2]-bounds[0],h:bounds[3]-bounds[1],opacity:op,hidden:!vis,blend:l.blendMode===BlendMode.MULTIPLY?'multiply':'normal'};
    if(l.kind===LayerKind.TEXT){
     var t=l.textItem;
     entry.type='text';entry.text=t.contents;entry.font=t.font;entry.size=t.size.as('pt')*source.resolution/72;
     entry.color='#'+t.color.rgb.hexValue;entry.baseline=t.position[1].as('px')-top;
     entry.anchor=t.position[0].as('px')-left;entry.align=String(t.justification);entry.tracking=t.tracking;
    }else{
     entry.type='image';entry.src=id+'.png';
     var temp=app.documents.add(Math.max(1,entry.w),Math.max(1,entry.h),source.resolution,'Layer export',NewDocumentMode.RGB,DocumentFill.TRANSPARENT);
     var blank=temp.activeLayer;app.activeDocument=source;
     var copy=l.duplicate(temp,ElementPlacement.PLACEATBEGINNING);app.activeDocument=temp;
     copy.allLocked=false;copy.opacity=100;copy.blendMode=BlendMode.NORMAL;
     var cb=box(copy);copy.translate(-cb[0],-cb[1]);blank.remove();
     temp.saveAs(new File(folder.fsName+'/'+entry.src),new PNGSaveOptions(),true,Extension.LOWERCASE);
     temp.close(SaveOptions.DONOTSAVECHANGES);app.activeDocument=source;
    }
    page.layers.push(entry);
   }
  }
  walk(board,1,true);result.pages.push(page);
 }
 var file=new File(folder.fsName+'/layers.json');file.encoding='UTF8';file.open('w');file.write(json(result));file.close();
 return 'Exported '+result.pages.length+' pages: '+result.pages[0].layers.length+' and '+result.pages[1].layers.length+' layers';
}catch(e){return 'ERROR line '+e.line+': '+e.message;}finally{app.preferences.rulerUnits=units;app.displayDialogs=dialogs;app.activeDocument=source;}
}());
