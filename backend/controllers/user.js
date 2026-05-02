const bcrypt = require('bcrypt')
const User = require('../models/user/User')
const ROLES_LIST = require('../config/rolesList')
const { CustomError } = require('../middleware/errorHandler')
const { validateAuthInputField, validateObjectId, validateCSVRow } = require('../utils/validation')

exports.getAll = async (req, res, next) => {
    try {
        const query = req.roles.includes(ROLES_LIST.Root) ? {} : { $or: [{ roles: ROLES_LIST.User }, { _id: req.user._id }], roles: { $ne: ROLES_LIST.Root }}
        const users = await User.find(query).sort({ isOnline: -1, lastActive: -1 }).select('-password -otp').lean().exec()
        if (!users?.length) throw new CustomError('No users found', 404)
        
        res.status(200).json(users)
    } catch (error) {
        next(error)
    }
}

exports.create = async (req, res, next) => {
    try {
        const { name, email, password, roles, active } = req.body

        validateAuthInputField({ name, email, password })

        if(roles){if (!Array.isArray(roles) || !roles.length) throw new CustomError('Invalid roles data type received', 400)}
        if(active){if(typeof active !== 'boolean') throw new CustomError('Invalid active data type received', 400)}
    
        const duplicateEmail = await User.findOne({ email }).collation({ locale: 'en', strength: 2 }).lean().exec()
        if(duplicateEmail) throw new CustomError('Email already in use', 409)
    
        const hashedPassword  = await bcrypt.hash(password, 10)
        
        if(roles.includes(ROLES_LIST.Admin) && req.roles.includes(ROLES_LIST.Admin)) throw new CustomError('Not authorized to create admin', 401)
    
        const createUser = { name: name.trim(), email: email.trim(), password: { hashed: hashedPassword }, roles: roles ?? [ROLES_LIST.User], active: active ?? true}
        
        const user = await User.create(createUser)
        if(!user) throw new CustomError('Invalid user data received', 400)
    
        res.status(201).json({ _id: user._id, name: user.name, email: user.email, roles: user.roles, active: user.active, isOnline: user.isOnline, lastActive: user.lastActive})
    } catch (error) {
        next(error)
    }
}

exports.update = async (req, res, next) => {
    try {
        const { id, name, email, password, roles, active } = req.body
    
        validateObjectId(id, 'User')
        
        const checkUser = await User.findById(id).exec()
        if (!checkUser) throw new CustomError('User not found', 400)
    
        const updateFields = {}
    
        if(name) { 
            validateAuthInputField({ name })
            updateFields.name = name 
        }
    
        if(email){
            validateAuthInputField({ email })
            const duplicateEmail = await User.findOne({ email }).collation({ locale: 'en', strength: 2 }).lean().exec()
            if (duplicateEmail && duplicateEmail?._id.toString() !== id) throw new CustomError('Email already in use', 409)
            updateFields.email = email
        }
    
        if(password){
            validateAuthInputField({ password })
            updateFields.password = { hashed: await bcrypt.hash(password, 10), errorCount: 0}
        }
    
        if(roles){
            if (!Array.isArray(roles) || !roles.length) throw new CustomError('Invalid roles data type received', 400)
            updateFields.roles = roles
        }

        if (typeof active === 'boolean') {
            updateFields.active = active
            if (active) {
                Object.assign(updateFields, { 
                    password: { hashed: checkUser.password.hashed, errorCount: 0 },
                    otp: { requests: 0, errorCount: 0 }
                })
            } else {
                updateFields.isOnline = false
            }
        }
        
        const verifyRole = await User.findById(id).lean().exec()
        if(verifyRole.roles.includes(ROLES_LIST.Root)) throw new CustomError('Not authorized to edit root user', 401)
        if(req.roles.includes(ROLES_LIST.Admin) && verifyRole.roles.includes(ROLES_LIST.Admin)) throw new CustomError('Not authorized to edit this admin', 401)

        const updatedUser = await User.findByIdAndUpdate(id, { $set: updateFields }, { new: true, runValidators: true }).lean().exec()
        if (!updatedUser) throw new CustomError( 'User not found, something went wrong, during update', 404)

        const query = req.roles.includes(ROLES_LIST.Root) ? {} : { $or: [{ roles: ROLES_LIST.User }, { _id: req.user._id }], roles: { $ne: ROLES_LIST.Root }}
        const users = await User.find(query).sort({ isOnline: -1, lastActive: -1 }).select('-password -otp').lean().exec()
        
        res.status(200).json(users)
    } catch (error) {
        next(error)
    }
}

exports.delete = async (req, res, next) => {
    try {
        const { id } = req.params

        validateObjectId(id, 'User')
    
        const verifyRole = await User.findById(id).lean().exec()
        if(verifyRole.roles.includes(ROLES_LIST.Root)) throw new CustomError('Not authorized to delete root user', 401)
        if(req.roles.includes(ROLES_LIST.Admin) && verifyRole.roles.includes(ROLES_LIST.Admin)) throw new CustomError('Not authorized to delete this admin', 401)
        
        const user = await User.findByIdAndDelete(id).lean().exec()
        if (!user) throw new CustomError(400).json('User not found', 404)
    
        res.status(200).json(user)
    } catch (error) {
        next(error)
    }
}

const parseCSVLine = (line) => {
    const result = []
    let current = ''
    let inQuotes = false
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i]
        const nextChar = line[i + 1]
        
        if (inQuotes) {
            if (char === '"' && nextChar === '"') {
                current += '"'
                i++
            } else if (char === '"') {
                inQuotes = false
            } else {
                current += char
            }
        } else {
            if (char === '"') {
                inQuotes = true
            } else if (char === ',') {
                result.push(current.trim())
                current = ''
            } else {
                current += char
            }
        }
    }
    
    result.push(current.trim())
    
    if (inQuotes) {
        return null
    }
    
    return result
}

const parseCSV = (buffer) => {
    return new Promise((resolve, reject) => {
        const results = []
        const content = buffer.toString('utf-8')
        const lines = content.split(/\r?\n/)
        
        let headerValues = null
        let headerLineNumber = 0
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim()
            if (line && line.includes(',')) {
                const parsed = parseCSVLine(lines[i])
                if (parsed && parsed.length > 0) {
                    headerValues = parsed.map(h => h.trim().toLowerCase())
                    headerLineNumber = i + 1
                    break
                }
            }
        }
        
        if (!headerValues) {
            return reject(new Error('No valid header row found in CSV'))
        }
        
        const dataLines = []
        
        for (let i = headerLineNumber; i < lines.length; i++) {
            const line = lines[i]
            const trimmedLine = line.trim()
            if (trimmedLine) {
                dataLines.push({
                    lineNumber: i + 1,
                    content: line
                })
            }
        }
        
        for (const { lineNumber, content } of dataLines) {
            const values = parseCSVLine(content)
            
            if (values === null) {
                return reject(new Error(`Invalid CSV format at line ${lineNumber}: unclosed quote`))
            }
            
            if (values.length !== headerValues.length) {
                return reject(new Error(`Column count mismatch at line ${lineNumber}: expected ${headerValues.length} columns, got ${values.length}`))
            }
            
            const row = {}
            for (let j = 0; j < headerValues.length; j++) {
                const header = headerValues[j]
                const value = values[j] ? values[j].trim() : ''
                row[header] = value
            }
            
            row.__lineNumber = lineNumber
            results.push(row)
        }
        
        resolve(results)
    })
}

const generateDefaultPassword = (email, name) => {
    const base = (name?.substring(0, 3) || 'User') + (email?.split('@')[0]?.substring(0, 3) || 'Test')
    const random = Math.random().toString(36).substring(2, 6)
    return base.charAt(0).toUpperCase() + base.slice(1) + '@' + random + '123'
}

exports.importCSV = async (req, res, next) => {
    try {
        if (!req.file) {
            throw new CustomError('No CSV file provided', 400)
        }

        const rows = await parseCSV(req.file.buffer)
        
        if (!rows.length) {
            throw new CustomError('CSV file is empty', 400)
        }

        const validationErrors = []
        const validatedUsers = []
        const emailSet = new Set()

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i]
            const rowNumber = row.__lineNumber

            const { errors, validated } = validateCSVRow(row, rowNumber)

            if (errors.length > 0) {
                validationErrors.push({
                    row: rowNumber,
                    errors: errors.map(e => ({ field: e.field, message: e.message }))
                })
                continue
            }

            const emailLower = validated.email.toLowerCase()
            if (emailSet.has(emailLower)) {
                validationErrors.push({
                    row: rowNumber,
                    errors: [{ field: 'email', message: 'Duplicate email in CSV file' }]
                })
                continue
            }
            emailSet.add(emailLower)

            validatedUsers.push({
                ...validated,
                originalRow: row,
                __lineNumber: rowNumber
            })
        }

        if (validatedUsers.length > 0) {
            const emailsToCheck = validatedUsers.map(u => u.email)
            const existingUsers = await User.find({ 
                email: { $in: emailsToCheck } 
            }).collation({ locale: 'en', strength: 2 }).lean().exec()

            if (existingUsers.length > 0) {
                const existingEmails = new Set(existingUsers.map(u => u.email.toLowerCase()))
                
                for (let i = validatedUsers.length - 1; i >= 0; i--) {
                    const user = validatedUsers[i]
                    if (existingEmails.has(user.email.toLowerCase())) {
                        validationErrors.push({
                            row: user.__lineNumber,
                            errors: [{ field: 'email', message: 'Email already exists in database' }]
                        })
                        validatedUsers.splice(i, 1)
                    }
                }
            }
        }

        if (validationErrors.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'Validation failed',
                totalRows: rows.length,
                validRows: validatedUsers.length,
                errorRows: validationErrors.length,
                errors: validationErrors.sort((a, b) => a.row - b.row)
            })
        }

        if (req.roles.includes(ROLES_LIST.Admin)) {
            const hasAdminRole = validatedUsers.some(u => u.role === ROLES_LIST.Admin || u.role === ROLES_LIST.Root)
            if (hasAdminRole) {
                throw new CustomError('Not authorized to create admin or root users', 401)
            }
        }

        if (req.roles.includes(ROLES_LIST.Root) === false) {
            const hasRootRole = validatedUsers.some(u => u.role === ROLES_LIST.Root)
            if (hasRootRole) {
                throw new CustomError('Not authorized to create root users', 401)
            }
        }

        const usersToCreate = []
        for (const user of validatedUsers) {
            const password = generateDefaultPassword(user.email, user.name)
            const hashedPassword = await bcrypt.hash(password, 10)
            
            usersToCreate.push({
                name: user.name,
                email: user.email,
                phone: user.phone || undefined,
                password: { hashed: hashedPassword },
                roles: [user.role],
                active: true
            })
        }

        const createdUsers = await User.create(usersToCreate)

        const result = {
            success: true,
            message: 'Users imported successfully',
            totalRows: rows.length,
            createdCount: createdUsers.length,
            users: createdUsers.map(u => ({
                _id: u._id,
                name: u.name,
                email: u.email,
                phone: u.phone,
                roles: u.roles,
                active: u.active
            }))
        }

        res.status(201).json(result)
    } catch (error) {
        next(error)
    }
}