// From the second night on, one thing in the house is different. The first house
// of the day stays plain, so everybody's daily score is earned under the same rules.
// Pure: a mood is a name, a promise and a few numbers that other modules read.
const PLAIN={id:'plain',name:'',say:'',golden:2,window:5,dodge:1,silk:1,gravity:1};
export const MOODS=[
 {id:'gilded',name:'A gilded night',say:'Four golden moths instead of two.',golden:4},
 {id:'feather',name:'Light as dust',say:'You jump twice as high and fall like a feather.',gravity:.5},
 {id:'waltz',name:'A slow waltz',say:'Chains hold for eight seconds.',window:8},
 {id:'whiskers',name:'Whiskers up',say:'Every leap you dodge pays triple.',dodge:3},
 {id:'spindle',name:'A full spindle',say:'Silk comes back three times as fast.',silk:3}
].map(m=>Object.freeze({...PLAIN,...m}));
// Five nights in a row bring five different moods; another day starts elsewhere in the round.
export function moodFor(day,night){return night<2?PLAIN:MOODS[(((day+night)%MOODS.length)+MOODS.length)%MOODS.length];}
