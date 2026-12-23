// La base de datos de la web. Neon deja su dirección en DATABASE_URL al conectarla al proyecto en Vercel.
import pg from 'pg'
import { none, pooled, world } from './mundo.js'

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
export const api = url ? world(pooled(new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000 }).on('error', console.error))) : none
