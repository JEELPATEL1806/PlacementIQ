const multer = require('multer');

const maxMb = Number(process.env.MAX_UPLOAD_MB) || 5;

// Keep the PDF in memory (it is sent straight to the ML service); only PDFs, limited size
module.exports = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxMb * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const isPdf = file.mimetype === 'application/pdf' && file.originalname.toLowerCase().endsWith('.pdf');
    cb(isPdf ? null : Object.assign(new Error('Only PDF files are allowed'), { status: 400 }), isPdf);
  },
}).single('resume');
