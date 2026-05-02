const assert = require('assert')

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

console.log('Running CSV Parser Tests...')

async function runTests() {
    let passed = 0
    let failed = 0
    
    const tests = [
        {
            name: 'parseCSVLine - simple CSV line without quotes',
            fn: () => {
                const line = 'name,email,phone'
                const result = parseCSVLine(line)
                assert.deepStrictEqual(result, ['name', 'email', 'phone'])
            }
        },
        {
            name: 'parseCSVLine - quoted fields containing commas',
            fn: () => {
                const line = '"Smith, John",john@example.com,123456'
                const result = parseCSVLine(line)
                assert.deepStrictEqual(result, ['Smith, John', 'john@example.com', '123456'])
            }
        },
        {
            name: 'parseCSVLine - multiple quoted fields',
            fn: () => {
                const line = '"Doe, Jane",jane@example.com,"New York, NY"'
                const result = parseCSVLine(line)
                assert.deepStrictEqual(result, ['Doe, Jane', 'jane@example.com', 'New York, NY'])
            }
        },
        {
            name: 'parseCSVLine - escaped quotes (double quotes)',
            fn: () => {
                const line = '"John ""The Boss"" Smith",john@example.com,123456'
                const result = parseCSVLine(line)
                assert.deepStrictEqual(result, ['John "The Boss" Smith', 'john@example.com', '123456'])
            }
        },
        {
            name: 'parseCSVLine - unclosed quotes returns null',
            fn: () => {
                const line = '"Smith, John,john@example.com,123456'
                const result = parseCSVLine(line)
                assert.strictEqual(result, null)
            }
        },
        {
            name: 'parseCSVLine - empty fields',
            fn: () => {
                const line = 'John,,john@example.com'
                const result = parseCSVLine(line)
                assert.deepStrictEqual(result, ['John', '', 'john@example.com'])
            }
        },
        {
            name: 'parseCSVLine - quoted empty fields',
            fn: () => {
                const line = 'John,"",john@example.com'
                const result = parseCSVLine(line)
                assert.deepStrictEqual(result, ['John', '', 'john@example.com'])
            }
        },
        {
            name: 'parseCSV - simple CSV file',
            fn: async () => {
                const csvContent = `name,email,phone
John Doe,john@example.com,123456
Jane Smith,jane@example.com,789012`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                const results = await parseCSV(buffer)
                
                assert.strictEqual(results.length, 2)
                assert.strictEqual(results[0].name, 'John Doe')
                assert.strictEqual(results[0].__lineNumber, 2)
                assert.strictEqual(results[1].name, 'Jane Smith')
                assert.strictEqual(results[1].__lineNumber, 3)
            }
        },
        {
            name: 'parseCSV - quoted fields containing commas',
            fn: async () => {
                const csvContent = `name,email,phone
"Smith, John",john@example.com,123456
"Doe, Jane",jane@example.com,789012`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                const results = await parseCSV(buffer)
                
                assert.strictEqual(results.length, 2)
                assert.strictEqual(results[0].name, 'Smith, John')
                assert.strictEqual(results[0].email, 'john@example.com')
                assert.strictEqual(results[0].__lineNumber, 2)
                assert.strictEqual(results[1].name, 'Doe, Jane')
                assert.strictEqual(results[1].__lineNumber, 3)
            }
        },
        {
            name: 'parseCSV - rejects unclosed quotes',
            fn: async () => {
                const csvContent = `name,email,phone
"Smith, John,john@example.com,123456`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                
                let rejected = false
                try {
                    await parseCSV(buffer)
                } catch (error) {
                    rejected = error.message.includes('unclosed quote')
                }
                assert.strictEqual(rejected, true)
            }
        },
        {
            name: 'parseCSV - rejects column count mismatch',
            fn: async () => {
                const csvContent = `name,email,phone
John Doe,john@example.com
Jane Smith,jane@example.com,789012`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                
                let rejected = false
                try {
                    await parseCSV(buffer)
                } catch (error) {
                    rejected = error.message.includes('Column count mismatch')
                }
                assert.strictEqual(rejected, true)
            }
        },
        {
            name: 'parseCSV - handles BOM and empty lines',
            fn: async () => {
                const csvContent = `\uFEFF

name,email,phone

John Doe,john@example.com,123456

Jane Smith,jane@example.com,789012`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                const results = await parseCSV(buffer)
                
                assert.strictEqual(results.length, 2)
                assert.strictEqual(results[0].name, 'John Doe')
                assert.strictEqual(results[1].name, 'Jane Smith')
            }
        },
        {
            name: 'parseCSV - case-insensitive headers',
            fn: async () => {
                const csvContent = `Name,Email,Phone
John Doe,john@example.com,123456`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                const results = await parseCSV(buffer)
                
                assert.strictEqual(results.length, 1)
                assert.strictEqual(results[0].name, 'John Doe')
                assert.strictEqual(results[0].email, 'john@example.com')
                assert.strictEqual(results[0].phone, '123456')
            }
        },
        {
            name: 'parseCSV - rejects without valid header row',
            fn: async () => {
                const csvContent = `
   
This is just plain text
No commas here either`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                
                let rejected = false
                try {
                    await parseCSV(buffer)
                } catch (error) {
                    rejected = error.message.includes('No valid header row found')
                }
                assert.strictEqual(rejected, true)
            }
        },
        {
            name: 'parseCSV - complex CSV with mixed quoted and unquoted fields',
            fn: async () => {
                const csvContent = `name,email,phone,address
"Smith, John",john@example.com,123456,"123 Main St, New York, NY"
Jane Doe,jane@example.com,789012,456 Oak Ave
"Bob ""Builder"" Wilson",bob@example.com,345678,"789 Pine Rd, Los Angeles, CA"`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                const results = await parseCSV(buffer)
                
                assert.strictEqual(results.length, 3)
                assert.strictEqual(results[0].name, 'Smith, John')
                assert.strictEqual(results[0].address, '123 Main St, New York, NY')
                assert.strictEqual(results[1].name, 'Jane Doe')
                assert.strictEqual(results[1].address, '456 Oak Ave')
                assert.strictEqual(results[2].name, 'Bob "Builder" Wilson')
                assert.strictEqual(results[2].address, '789 Pine Rd, Los Angeles, CA')
            }
        },
        {
            name: 'parseCSV - line numbers are preserved correctly',
            fn: async () => {
                const csvContent = `# This is a comment
name,email,phone

John Doe,john@example.com,123456

"Smith, John",smith@example.com,789012`
                
                const buffer = Buffer.from(csvContent, 'utf-8')
                const results = await parseCSV(buffer)
                
                assert.strictEqual(results.length, 2)
                assert.strictEqual(results[0].__lineNumber, 4)
                assert.strictEqual(results[0].name, 'John Doe')
                assert.strictEqual(results[1].__lineNumber, 6)
                assert.strictEqual(results[1].name, 'Smith, John')
            }
        }
    ]
    
    for (const test of tests) {
        try {
            await test.fn()
            console.log(`✓ ${test.name}`)
            passed++
        } catch (error) {
            console.log(`✗ ${test.name}`)
            console.log(`  Error: ${error.message}`)
            failed++
        }
    }
    
    console.log('\n--- Test Results ---')
    console.log(`Passed: ${passed}`)
    console.log(`Failed: ${failed}`)
    console.log(`Total: ${passed + failed}`)
    
    if (failed > 0) {
        process.exit(1)
    }
}

runTests()
