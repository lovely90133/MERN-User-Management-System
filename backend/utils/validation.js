const mongoose = require('mongoose')
const validator = require('validator')
const { CustomError } = require('../middleware/errorHandler')
const ROLES_LIST = require('../config/rolesList')

const options = { host_whitelist: ['gmail.com', 'yahoo.com', 'outlook.com'] }

const validateAuthInputField = (fields) => {
    Object.entries(fields).forEach(([key, value]) => {
        validateAuthInput(key, value)
    })
}

const validateAuthInput = (fieldName, value) => {
    if (validator.isEmpty(value ?? '', { ignore_whitespace: true })) throw new CustomError(`${fieldName.charAt(0).toUpperCase() + fieldName.slice(1)} is required`, 400)

    if (fieldName.toLowerCase() === 'email' && !validator.isEmail(value, options)) throw new CustomError('Email not valid', 400)

    if (fieldName.toLowerCase() === 'password' && !validator.isStrongPassword(value)) throw new CustomError('Password not strong enough', 400)
}

const validatePhone = (phone) => {
    if (!phone || validator.isEmpty(phone, { ignore_whitespace: true })) {
        return null
    }
    const cleanedPhone = phone.trim()
    const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/
    if (!phoneRegex.test(cleanedPhone)) {
        throw new CustomError('Phone number format is invalid', 400)
    }
    return cleanedPhone
}

const validateRole = (role) => {
    if (!role || validator.isEmpty(role, { ignore_whitespace: true })) {
        return ROLES_LIST.User
    }
    const trimmedRole = role.trim()
    const validRoles = Object.values(ROLES_LIST)
    if (!validRoles.includes(trimmedRole)) {
        throw new CustomError(`Role must be one of: ${validRoles.join(', ')}`, 400)
    }
    return trimmedRole
}

const validateCSVRow = (row, rowIndex) => {
    const errors = []
    const validated = {}

    if (!row.name || validator.isEmpty(row.name, { ignore_whitespace: true })) {
        errors.push({ field: 'name', message: 'Name is required' })
    } else {
        validated.name = row.name.trim()
    }

    if (!row.email || validator.isEmpty(row.email, { ignore_whitespace: true })) {
        errors.push({ field: 'email', message: 'Email is required' })
    } else if (!validator.isEmail(row.email.trim(), options)) {
        errors.push({ field: 'email', message: 'Email format is invalid' })
    } else {
        validated.email = row.email.trim()
    }

    if (row.phone && !validator.isEmpty(row.phone, { ignore_whitespace: true })) {
        try {
            validated.phone = validatePhone(row.phone)
        } catch (error) {
            errors.push({ field: 'phone', message: error.message })
        }
    }

    const validRoles = Object.values(ROLES_LIST)
    if (row.role && !validator.isEmpty(row.role, { ignore_whitespace: true })) {
        const trimmedRole = row.role.trim()
        if (!validRoles.includes(trimmedRole)) {
            errors.push({ field: 'role', message: `Role must be one of: ${validRoles.join(', ')}` })
        } else {
            validated.role = trimmedRole
        }
    } else {
        validated.role = ROLES_LIST.User
    }

    return { rowIndex, errors, validated }
}
  
const validateObjectId = (id, idType) => {
    if (validator.isEmpty(id, { ignore_whitespace:true })) throw new CustomError(`${idType} id required`, 400)

    if (!mongoose.Types.ObjectId.isValid(id)) throw new CustomError(`No such ${idType.toLowerCase()} id found`, 404)
}

module.exports = { 
    validateAuthInputField, 
    validateObjectId, 
    validatePhone, 
    validateRole, 
    validateCSVRow 
}