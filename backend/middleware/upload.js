const multer = require('multer')
const path = require('path')
const { CustomError } = require('./errorHandler')

const storage = multer.memoryStorage()

const fileFilter = (req, file, cb) => {
    const allowedTypes = ['.csv', '.txt']
    const extname = path.extname(file.originalname).toLowerCase()
    
    if (allowedTypes.includes(extname) || file.mimetype === 'text/csv' || file.mimetype === 'application/csv') {
        cb(null, true)
    } else {
        cb(new CustomError('Only CSV files are allowed', 400), false)
    }
}

const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024
    }
})

module.exports = upload
