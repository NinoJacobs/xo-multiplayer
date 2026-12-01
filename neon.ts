import {defineConfig} from '@neon/config/v1';
export default defineConfig({functions:{game:{name:'XO multiplayer API',source:'server/index.ts',env:{
 BETTER_AUTH_SECRET:{value:process.env.BETTER_AUTH_SECRET,required:true},
 LIVE_SECRET:{value:process.env.NEON_REALTIME_SECRET,required:true},
 LIVE_URL:{value:process.env.NEON_REALTIME_URL,required:true}
}}}});
