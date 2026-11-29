// Small commercial and temporary-residential floor plans. Landmark keys match
// the contract controller; their coordinates are clear floor, never tabletops.
export const EXTRA_CONTRACT_PLANS={
 laundrette:{size:[12,10.8],height:2.58,warm:false,start:[2,0,1.15],yaw:180,
  rooms:[['wash',[0,8.2,0,5.8],'SELF SERVICE','tile'],['office',[8.2,12,0,4.2],'STAFF OFFICE','vinyl'],['stock',[8.2,12,4.2,5.8],'DETERGENT STORE','tile'],['boiler',[0,4,7.4,10.8],'BOILER ROOM','tile'],['repair',[4,8,7.4,10.8],'REPAIRS','vinyl'],['break',[8,12,7.4,10.8],'STAFF ROOM','vinyl']],
  partitions:[['x',8.2,0,5.8,[2.2,5]],['z',4.2,8.2,12,[]],['z',5.8,0,12,[6.7,10.3]],['z',7.4,0,12,[2.2,6.2,10.2]],['x',4,7.4,10.8,[]],['x',8,7.4,10.8,[]]],
  spots:{entry:[2,1.15],flat:[4.7,2.2],store:[10.3,5],plant:[2.2,9.4],office:[10.2,2.2],rear:[6.2,9.4],hall:[6.2,6.6],side:[10.2,9.4]},
  labels:{entry:'LAUNDRETTE ENTRANCE',flat:'FOLDING AISLE',store:'DETERGENT STORE',plant:'BOILER ROOM',office:'STAFF OFFICE',rear:'REPAIR ROOM',hall:'SERVICE PASSAGE',side:'STAFF ROOM'},power:[.28,1.35,9.8],
  corridors:[[0,12,5.88,7.32]],corridorLights:[[2.3,2.52,6.6],[6.2,2.52,6.6],[10.2,2.52,6.6]],
  lightLevels:{wash:.82,office:.42,stock:.35,boiler:.27,repair:.62,break:.28},ceilingColor:[.022,.031,.030]},
 motel:{size:[14.8,11.8],height:2.48,warm:true,start:[2.1,0,1.1],yaw:180,
  rooms:[['reception',[0,5,0,4.8],'NIGHT RECEPTION','carpet'],['room01',[5,9.9,0,4.8],'ROOM 01','carpet'],['room02',[9.9,14.8,0,4.8],'ROOM 02','carpet'],['room03',[0,4.8,6.4,11.8],'ROOM 03','carpet'],['room04',[4.8,9.8,6.4,11.8],'ROOM 04','carpet'],['linen',[9.8,14.8,6.4,9],'LINEN STORE','vinyl'],['maintenance',[9.8,14.8,9,11.8],'MAINTENANCE','tile']],
  partitions:[['z',4.8,0,14.8,[2.2,7.5,12.3]],['z',6.4,0,14.8,[2.2,7.4,12.3]],['x',5,0,4.8,[]],['x',9.9,0,4.8,[]],['x',4.8,6.4,11.8,[]],['x',9.8,6.4,11.8,[]],['z',9,9.8,14.8,[12.3]]],
  spots:{entry:[2.1,1.1],flat:[7.6,3.3],store:[7.4,8.1],plant:[12.4,10.3],office:[2.2,3.7],rear:[12.3,3.3],hall:[8.6,5.6],side:[2.2,8.1]},
  spawnSpots:{office:[2.2,3.3]}, // Clear of reception door's authored swing.
  labels:{entry:'MOTEL FRONT DOOR',flat:'ROOM 01',store:'ROOM 04',plant:'MAINTENANCE',office:'NIGHT RECEPTION',rear:'ROOM 02',hall:'GUEST CORRIDOR',side:'ROOM 03'},power:[14.52,1.35,10.8],
  corridors:[[0,14.8,4.88,6.32]],corridorLights:[[2.2,2.42,5.6],[6,2.42,5.6],[10,2.42,5.6],[13.5,2.42,5.6]],
  lightLevels:{reception:.48,room01:.12,room02:.20,room03:.14,room04:.35,linen:.62,maintenance:.27},ceilingColor:[.029,.023,.016]},
};
