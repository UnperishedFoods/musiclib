// run basic inputs
require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { S3Client, GetObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

//begin app open, pull page from /public
const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

//AUTH METHOD! (fixed backticks on endpoint so R2_ACCOUNT_ID injects properly)
const S3 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

//retrieve codes
const validCodes = JSON.parse(process.env.ACCESS_CODES || '{}');

//match passwords
function findMatchingCode(inputCode, codeMap) {
  if (typeof inputCode !== 'string' || !inputCode) {
    return null;
  }
  const inputBuf = Buffer.from(inputCode, 'utf8');
  for (const key of Object.keys(codeMap)) {
    const keyBuf = Buffer.from(key, 'utf8');
    if (inputBuf.length === keyBuf.length && crypto.timingSafeEqual(inputBuf, keyBuf)) {
      return key;
    }
  }
  return null;
}

// open the door
app.post('/api/unlock', async (req, res) => {
  const matchedCode = findMatchingCode(req.body?.code?.trim(), validCodes);

  // fail protocol
  if (!matchedCode) {
    return res.status(401).json({ error: 'Invalid access code.' });
  }

  //string mapper (handles "*" for full bucket OR specific file list)
  try {
    const entry = validCodes[matchedCode];
    let fileObjects = [];

    if (entry === '*') {
      // list every file in the bucket
      const listCommand = new ListObjectsV2Command({
        Bucket: process.env.R2_BUCKET_NAME,
      });
      const bucketData = await S3.send(listCommand);

      // filter out empty folder placeholders and keep file names + sizes
      fileObjects = (bucketData.Contents || [])
        .filter((item) => !item.Key.endsWith('/'))
        .map((item) => ({
          key: item.Key,
          size: item.Size,
        }));
    } else {
      const fileKeys = Array.isArray(entry) ? entry : [entry];
      fileObjects = fileKeys.map((key) => ({ key, size: null }));
    }

    //pull file
    const files = await Promise.all(
      fileObjects.map(async (file) => {
        const cleanFilename = path.basename(file.key);

        const command = new GetObjectCommand({
          Bucket: process.env.R2_BUCKET_NAME,
          Key: file.key,
          ResponseContentDisposition: `attachment; filename="${cleanFilename}"`,
        });

        //generate link (using S3 to match your client variable above)
        const url = await getSignedUrl(S3, command, { expiresIn: 900 });
        return {
          name: file.key,
          size: file.size,
          url,
        };
      })
    );

    res.json({ files });
  } catch (err) { //if poop
    console.error('R2 signing error:', err);
    res.status(500).json({ error: 'Unable to generate download links.' });
  }
});

//open sesame
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});