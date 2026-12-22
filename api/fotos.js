import * as blob from '@vercel/blob'
import { blobStore } from '../servidor/almacen.js'
import { service } from '../servidor/fotos.js'

export const { GET, POST } = service(blobStore(blob), process.env.CLAVE_FOTOS)
