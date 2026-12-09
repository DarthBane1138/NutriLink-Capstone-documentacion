const { HeadBucketCommand } = require('@aws-sdk/client-s3');
const r2 = require('../storage/r2.js');
const { R2_BUCKET } = require('../config.js');

async function checkR2() {
    try {
        await r2.send(new HeadBucketCommand({ Bucket: R2_BUCKET }));
        console.log(`Conexión a R2 OK. Bucket "${R2_BUCKET}" accesible.`);
    } catch (error) {
        console.error(`Error al conectar con R2 (bucket "${R2_BUCKET}"):`, error.message);
        process.exit(1);
    }
}

checkR2();
