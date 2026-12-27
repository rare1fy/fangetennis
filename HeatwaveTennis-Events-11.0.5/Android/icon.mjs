import sharp from 'sharp';
const image = sharp('frost.png');
const {width,height} = await image.metadata();
if(width!==height || width<512) throw Error('Expected a square launcher source >= 512px.');
for(const [size,output] of [[192,'res/mipmap-xxxhdpi/launcher.png'],[512,'res/drawable-nodpi/frost.png']]){
  await image.clone().resize(size,size).png().toFile(output);
}
