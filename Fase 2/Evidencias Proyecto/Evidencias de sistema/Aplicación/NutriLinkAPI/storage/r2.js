const { S3Client } = require('@aws-sdk/client-s3');
const { R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = require('../config.js')

const r2 = new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT,
    /*
    Desde la versión 3.729 el SDK calcula checksums por defecto. Al firmar una URL no
    hay cuerpo, así que inyecta el CRC32 de la cadena vacía y lo deja en la firma: el
    cliente sube el archivo real, el checksum no calza y el PUT falla con un error que
    parece de credenciales. R2 no los necesita.
    */
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
    credentials: {
        accessKeyId: R2_ACCESS_KEY_ID,
        secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
})

module.exports = r2
