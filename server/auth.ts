import { betterAuth } from 'better-auth';
import { anonymous, bearer } from 'better-auth/plugins';
import { Pool } from 'pg';
export const pool = new Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:12000});
export const origins = ['https://ninojacobs.github.io','http://localhost:5173','http://127.0.0.1:5173'];
export function authOptions(origin:string, database=pool) { return {
 database, secret:process.env.BETTER_AUTH_SECRET!, baseURL:origin,
 trustedOrigins:[origin,...origins], plugins:[anonymous(),bearer()],
 session:{expiresIn:60*60*24*7}, advanced:{disableCSRFCheck:false},
}; }
const buildAuth=(origin:string)=>betterAuth(authOptions(origin));
const instances = new Map<string,ReturnType<typeof buildAuth>>();
export function authFor(origin:string){if(!instances.has(origin))instances.set(origin,buildAuth(origin));return instances.get(origin)!;}
