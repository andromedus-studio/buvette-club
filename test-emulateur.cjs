const {spawnSync}=require('node:child_process');
// L'émulateur 1.19.x n'inclut pas tous les messages de validation en français.
const result=spawnSync(process.execPath,[require.resolve('firebase-tools/lib/bin/firebase.js'),'emulators:exec','--project','demo-buvette','--only','firestore','node test-firestore.cjs'],{
  cwd:__dirname,stdio:'inherit',env:{...process.env,CI:'true',JAVA_TOOL_OPTIONS:(process.env.JAVA_TOOL_OPTIONS||'')+' -Duser.language=en -Duser.country=US'}
});
if(result.error){console.error(result.error);process.exit(1);}
process.exit(result.status===null?1:result.status);
