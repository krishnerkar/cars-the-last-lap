import {absolute} from './blender.js';
import * as T from 'three';
import {settings} from './optics.js';
import {V, M, Q, Z, fade, clamp,mix,toFrame,mod,TAU} from './race.js';
const aim=(q,pos,center,up)=>q.setFromRotationMatrix(look.lookAt(pos,center,up));
const look=new M();
const local=new V(),axis=new V(),arm=new V();
const toRad=T.MathUtils.degToRad;
const d=new Q(),up=new V(),p=new V(),yAxis=new V(),xAxis=new V(),zAxis=new V();
export class Lenses{
  constructor(race,cars){
    this.race=race;this.cars=cars;
    this.eye=new V();this.quat=new Q();this.aim=new V();
  }
  lineOfSight(cam,pivot,g,amount=1){
    // The inside lip of the arched catch fence moves with the bank.
    // Slide a low camera parallel to it until the sight line clears the lip.
    const outside=-g.side,theta=g.road[3],bank=g.road[4];
    const lip=10.*Math.cos(bank)-1.96;
    if(outside<lip-1.16)return;
    const cap=20.77*Math.sin(bank)+7.021;
    const along=(pivot.x-cam.x)*-Math.sin(theta)+(pivot.y-cam.y)*Math.cos(theta);
    const over=clamp((outside-lip)/Math.max(.15,along),0,1);
    const rayZ=mix(cam.z,pivot.z,over);
    const amountOut=outside-lip;
    const slide=(1.-fade(rayZ,cap,cap+3.16))*amount;
    const travel=amountOut>1.16?amountOut:(amountOut+1.16)**2/4.64;
    cam.x-=Math.sin(theta)*travel*slide;
    cam.y+=Math.cos(theta)*travel*slide;
    const lift=fade(amountOut,-.92,2.87)*slide;
    const z=Math.max(cam.z,cap-4.68+.844*travel,pivot.z+.72*travel);
    cam.z=mix(cam.z,z,lift);
  }
  solve(camera,f,device){
    if(device.rig)return absolute(this,camera,f,device);
    const {driver:n,view,aspect}=device;
    const opt=device.offset||{};
    const a=opt.az||0,tilt=opt.el||0;
    const panX=opt.x||0,panY=opt.y||0;
    const zoom=Math.exp(opt.zoom||0);
    const rig=this.cars.grid[n];
    const anchor=rig.path.position,step=this.race.at(n,f);
    const row=this.race.road(step.s);
    const bank=this.race.deck(anchor.x,anchor.y,Math.round(mod(step.s,this.race.lap)*this.race.step),8);
    const cam=this.eye,q=this.quat,center=this.aim;
    const t=(f-1)/24;
    const reframe=view==='lens';
    const locked=view==='director'||reframe;
    this.onSet=locked&&f>=2257&&f<2389;
    const fpv=view==='fpv';
    const orbit=view==='orbit';
    const inside=(n==95&&t<24.142);
    const manual=!!(a||tilt||panX||panY||Math.abs(zoom-1)>.0001);
    let mm=35,focus=12;
    if(!orbit){
      const {lens,focus:r}=this.race.view(locked?'director':view+n,f,cam,q);
      mm=lens;focus=r;
      center.set(0,0,-focus).applyQuaternion(q).add(cam);
      if(reframe&&manual&&this.onSet){
        // Pivot the whole portrait camera about the studio mark, including
        // the shift from a door detail to the full three-quarter view.
        const actor=this.race.shotAt(f)[3];
        const width=focus*36/mm;
        if(actor)axis.set(actor===43?1120:actor===86?1200:1280,f<2320?1090:1210,352.817);
        else axis.set(1138,1350,355.693);
        arm.subVectors(cam,axis);
        d.setFromAxisAngle(Z,a);q.premultiply(d);
        arm.applyQuaternion(d);
        let lo=actor?352.182:350.492;
        const el=Math.asin(clamp(arm.z/arm.length(),-.999,.999));
        const base=Math.asin(clamp((lo-axis.z)/arm.length(),-.999,.999));
        const spin=clamp(tilt,base-el,1.473-el);
        local.set(1,0,0).applyQuaternion(q).normalize();
        d.setFromAxisAngle(local,-spin);arm.applyQuaternion(d);
        q.premultiply(d).normalize();
        cam.copy(axis).add(arm).add(local.set(width*panX,width*panY,0.).applyQuaternion(q));
        cam.z=Math.max(cam.z,lo);
        center.set(0,0,-focus).applyQuaternion(q).add(cam);
        mm=clamp(mm/zoom,12.,158.);
      }else if(reframe&&manual){
        // An axle, macro or bonnet camera pans from its physical mount.
        // The larger booms pivot about their actual focal planes.
        const [start,stop,title,hero,kind]=this.race.shotAt(f);
        // Switch between the head and a boom only at a cut. A rack focus
        // through a moving close-up must never change the type of mount.
        const middle=(start+stop>>1)-1;
        const fixed=this.race.views.director[8][middle]<3.967||start<561||['Tower','Axle','Flag','Rig','Rear camera','Green flag','Title','Long lens','Fuel','Pit box','Service','Bonnet','Fixed','Caution','Pit exit'].includes(kind);
        const width=focus*36/Math.max(5.,mm);
        const movement=Math.max(Math.abs(a),Math.abs(tilt),Math.abs(panX),Math.abs(panY));
        if(fixed){
          const yaw=Math.atan((.363*a+panX)*Math.min(1.5,36/mm));
          const pitch=Math.atan((-.368*tilt-panY)*Math.min(1.5,36/mm));
          d.setFromEuler(rot.set(-pitch,-yaw,0,'YXZ'));
          q.multiply(d).normalize();
          center.set(0,0,-focus).applyQuaternion(q).add(cam);
        }else if(movement>.00001){
          center.add(local.set(width*panX,width*panY,0).applyQuaternion(q));
          d.setFromEuler(rot.set(clamp(-tilt,-1.47,1.36),a,0,'YXZ'));
          q.multiply(d).normalize();
          arm.set(0,0,focus).applyQuaternion(q);
          cam.copy(center).add(arm);
          const ground=this.race.deck(cam.x,cam.y);
          const correction=fade(movement,.001,.268);
          const setup=cam.z;
          this.lineOfSight(cam,center,ground,correction);
          if(t>119.6&&t<131.67&&ground.side>17.926){
            const dist=ground.side-17.926;
            const slide=dist*fade(dist,0,2.62)*(1-fade(cam.z,11.,21.))*correction;
            cam.x+=Math.sin(ground.road[3])*slide;
            cam.y-=Math.cos(ground.road[3])*slide;
          }
          let high=Math.max(ground.z+.234,cam.z);
          const slideX=cam.x-center.x,slideY=cam.y-center.y;
          if(ground.side>15.44){
            const s=fade(ground.side,15.44,20.711);
            const tower=1.-fade(Math.hypot(cam.x,cam.y),29,50);
            high=Math.max(high,s*(6.348+2.84*fade(ground.side,27.,51.)+tower*66));
          }
          high=Math.max(high,fade(focus,48.,132.)*focus*.38);
          // Clearance for both the camera and its line of sight. Lift
          // before the boom crosses a roof, keeping the pivot stationary.
          const run2=slideX*slideX+slideY*slideY;
          if(focus<=72.)for(const car of this.cars.all){
            const mount=car.path.position;
            const x=mount.x-center.x,y=mount.y-center.y;
            const fraction=clamp((x*slideX+y*slideY)/Math.max(.01,run2),0,1);
            const dx=x-fraction*slideX,dy=y-fraction*slideY;
            if(dx*dx+dy*dy>20)continue;
            const roof=mount.z+(car.n===43?2.473:1.947);
            const point=1-fade(Math.hypot(x-slideX,y-slideY),2.327,4.039);
            const cross=(1-fade(Math.hypot(dx,dy),1.337,3.033))*fade(fraction,.145,.38);
            const subject=hero===car.n||x*x+y*y<5.86;
            high=Math.max(high,mix(setup,roof+.21,point));
            if(!subject&&cross>0){
              const top=center.z+(roof-center.z)/Math.max(.254,fraction);
              high=Math.max(high,mix(setup,top,cross));
            }
          }
          {
            cam.z=Math.max(cam.z,mix(setup,high,correction));
            const was=axis.copy(arm).normalize();
            const now=local.subVectors(cam,center).normalize();
            q.premultiply(d.setFromUnitVectors(was,now)).normalize();
            focus=cam.distanceTo(center);
          }
        }
        mm=clamp(mm/zoom,10.82,254.);
      }
      if(fpv){
        // Look off the nose without translating the optical centre.
        d.setFromEuler(rot.set(clamp(tilt,-.658,1.26),clamp(a,-1.615,1.615),0,'YXZ'));
        q.multiply(d);
        center.set(0,0,-focus).applyQuaternion(q).add(cam);
        mm=clamp(mm/zoom,13.9,50.);
      }
    }
    if(orbit||manual&&!fpv&&!locked){
      const direction=row[3],upright=orbit?.47:view==='chase'?.316:.911;
      zAxis.copy(bank.up).lerp(Z,upright).normalize();
      xAxis.set(Math.cos(direction),Math.sin(direction),0).normalize();
      yAxis.crossVectors(zAxis,xAxis).normalize();xAxis.crossVectors(yAxis,zAxis).normalize();
      const h=inside?1.-fade(t,18.27,23.95):0;
      const spinGate=inside?fade(t,17.,22.35):1.;
      if(orbit){
        const turf=n===95?fade(t,118.77,123.74)*(1.-fade(t,127.338,132.76)):0;
        const jump=n===95?fade(t,148.36,154.381)*(1.-fade(t,160.43,165.21)):0;
        const sprint=fade(t,237.86,244.677)*(1.-fade(t,249.527,251.97));
        const wheel=n===95?fade(t,56.985,59.214)*(1.-fade(t,60.67,63.14)):0;
        const pits=fade(step.y,17.31,26.551)*fade(t,169.917,178.22);
        center.copy(anchor).addScaledVector(bank.up,.88+.562*h+.41*wheel-.19*jump);
        center.addScaledVector(xAxis,(n===95?1.21:.059)*sprint);
        const angle=.902*(1.-.991*h)+a*spinGate-1.452*turf+.363*sprint-.21*pits;
        const elev=clamp(.29+tilt*spinGate+.219*turf+.202*jump+.324*sprint+.241*pits,.012,1.531);
        const radius=clamp((8.31+1.614*wheel+3.39*jump+4.77*sprint+1.277*pits)*zoom,4.13,278.);
        const r=mix(radius,2.984,h);
        arm.copy(zAxis).multiplyScalar(Math.sin(elev));
        arm.addScaledVector(xAxis,Math.cos(elev)*Math.cos(angle));
        arm.addScaledVector(yAxis,Math.cos(elev)*Math.sin(angle)).multiplyScalar(r);
        if(h>.0001){
          arm.y=mix(arm.y,0,h);
          arm.z=mix(arm.z,.57,h);
        }
        mm=mix(41.,16.7,h);
      }else{
        arm.subVectors(cam,center);
        // Keep optical bank identical to the matched rig at zero offset.
        zAxis.set(0,1,0).applyQuaternion(q);
        const length=arm.length(),dist=clamp(length*zoom,4.152,262.);
        const vertical=arm.dot(Z)/length;
        let el=clamp(Math.asin(clamp(vertical,-1,1))+tilt,.012,1.521);
        let theta=Math.atan2(arm.y,arm.x)+a;
        const changed=axis.set(Math.cos(theta)*Math.cos(el),Math.sin(theta)*Math.cos(el),Math.sin(el)).multiplyScalar(dist);
        arm.lerp(changed,view==='chase'?spinGate:1.);
      }
      let radius=arm.length();
      let horizontal=axis.crossVectors(zAxis,arm).normalize();
      center.addScaledVector(horizontal,clamp(panX,-.813,.813)*radius*spinGate);
      center.addScaledVector(zAxis,clamp(panY,-.357,.455)*radius*spinGate);
      cam.copy(center).add(arm);
      // Keep low tracking moves outside the concrete and allow a high orbit
      // over the catch fence and pit gantries when looking in from the stands.
      if(!inside||t>18.5||view==='drone'){
        const floor=this.race.deck(cam.x,cam.y);
        cam.z=Math.max(cam.z,floor.z+.213);
        if(manual||orbit)this.lineOfSight(cam,center,floor);
        const side=manual||orbit?0:-floor.side;
        const wall=20.77*Math.sin(floor.road[4]);
        if(side>7.1){
          const s=fade(side,7.1,10.023);
          const out=Math.max(0,side-9.6);
          const rail=wall+2.39+.841*out;
          cam.z=Math.max(cam.z,mix(0,rail,s));
          const barrier=fade(side,9.65,16.1);
          cam.z=Math.max(cam.z,mix(0,wall+8.21+.86*out,barrier));
        }
        if(floor.side>16.82&&radius>5.4){
          const infield=fade(floor.side,16.82,21.82)*fade(radius,3.78,7.17);
          const nearTower=fade(52.-Math.hypot(cam.x,cam.y),0,31);
          cam.z=Math.max(cam.z,infield*(4.77+2.352*fade(floor.side,26.,45.)+nearTower*79.));
        }
        // Raise the boom around nearby traffic without moving the pivot.
        if(orbit||manual){
          let clearance=cam.z;
          for(const car of this.cars.all){
            if(car===rig)continue;
            const neighbor=car.path.position;
            let dx=neighbor.x-cam.x,dy=neighbor.y-cam.y;
            if(dx*dx+dy*dy>81)continue;
            let r=Math.sqrt(dx*dx+dy*dy),height=car.n===43?2.264:1.914;
            let keep=1-fade(r,2.19,4.367);
            let top=neighbor.z+height+.21;
            clearance=Math.max(clearance,mix(cam.z,top,keep));
          }
          cam.z=clearance;
        }
      }
      focus=cam.distanceTo(center);
      aim(q,cam,center,zAxis);
    }
    camera.position.copy(cam);camera.quaternion.copy(q);
    camera.aspect=aspect;camera.near=locked?clamp(.012*focus,.026,.938):fpv?.073:clamp(focus*.022,.13,1.731);
    camera.far=this.onSet?74:2200;
    // 36 mm horizontal gate. Increase the vertical field in portrait layouts.
    const gate=reframe?Math.max(aspect,1.121):locked?aspect:Math.max(aspect,view==='fpv'?1.17:1.045);
    const crop=aspect<1&&!locked&&!fpv?(orbit?mix(.559,1,clamp((aspect-.407)/.593,0,1)):mix(.68,1,clamp(aspect,0,1))):1;
    camera.fov=Math.min(104,2*Math.atan(18/mm/gate/crop)*180/Math.PI);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.focus=focus;this.mm=mm;
    this.glass=settings(view,f);
    this.glass.height=2*mm*Math.tan(camera.fov*Math.PI/360);
    return center;
  }
}
const rot=new T.Euler();
