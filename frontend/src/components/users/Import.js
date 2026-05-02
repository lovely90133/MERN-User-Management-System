import { useRef, useState } from 'react'
import { Alert, Button, Form, Modal, Table, ProgressBar, Badge } from 'react-bootstrap'
import { useUserContext } from '../../context/user'
import { useAuthContext } from '../../context/auth'
import { FaFileUpload, FaTimes } from 'react-icons/fa'
import { BsUpload } from 'react-icons/bs'
import useAxiosPrivate from '../../hooks/useAxiosPrivate'

const Import = () => {
  const axiosPrivate = useAxiosPrivate()
  const { dispatch } = useUserContext()
  const { auth } = useAuthContext()
  const [show, setShow] = useState(false)
  const [error, setError] = useState(null)
  const [success, setSuccess] = useState(null)
  const [selectedFile, setSelectedFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [validationErrors, setValidationErrors] = useState([])
  const [importResult, setImportResult] = useState(null)
  const fileInputRef = useRef(null)

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    setError(null)
    setSuccess(null)
    setValidationErrors([])
    setImportResult(null)

    if (file) {
      if (!file.name.toLowerCase().endsWith('.csv')) {
        setError('Please select a CSV file')
        return
      }
      setSelectedFile(file)
    }
  }

  const handleClearFile = () => {
    setSelectedFile(null)
    setError(null)
    setSuccess(null)
    setValidationErrors([])
    setImportResult(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleImport = async () => {
    if (!selectedFile) {
      setError('Please select a CSV file first')
      return
    }

    if (!auth) {
      setError('You must be logged in')
      return
    }

    setUploading(true)
    setError(null)
    setSuccess(null)
    setValidationErrors([])
    setImportResult(null)

    const formData = new FormData()
    formData.append('csvFile', selectedFile)

    try {
      const response = await axiosPrivate.post('/api/users/import', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      })

      setImportResult(response.data)
      setSuccess(`Successfully imported ${response.data.createdCount} users`)
      
      if (response.data.users && response.data.users.length > 0) {
        dispatch({ type: 'IMPORT_USERS', payload: response.data.users })
      }
      
    } catch (err) {
      if (err.response?.data) {
        const data = err.response.data
        if (data.errors && data.errors.length > 0) {
          setValidationErrors(data.errors)
          setError(`Validation failed. ${data.errorRows} row(s) have errors out of ${data.totalRows} total rows.`)
        } else {
          setError(data.error || data.message || 'Import failed')
        }
      } else {
        setError('Network error occurred during import')
      }
    } finally {
      setUploading(false)
    }
  }

  const handleClose = () => {
    setShow(false)
    setError(null)
    setSuccess(null)
    setSelectedFile(null)
    setUploading(false)
    setValidationErrors([])
    setImportResult(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const getFieldDisplayName = (field) => {
    const fieldNames = {
      name: 'Name',
      email: 'Email',
      phone: 'Phone',
      role: 'Role'
    }
    return fieldNames[field] || field
  }

  return (
    <>
      <Button 
        variant="outline-success" 
        className="mb-2 ms-2"
        onClick={() => setShow(true)}
      >
        <BsUpload className="me-1" /> Import CSV
      </Button>

      <Modal show={show} onHide={handleClose} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>
            <FaFileUpload className="me-2" />
            Import Users from CSV
          </Modal.Title>
        </Modal.Header>
        
        <Modal.Body>
          <div className="mb-3">
            <h6>CSV Format Requirements:</h6>
            <small className="text-muted">
              The CSV file should contain the following columns (case-insensitive):
            </small>
            <ul className="mt-2 small">
              <li><code>name</code> - <span className="text-danger">Required</span>: User's full name</li>
              <li><code>email</code> - <span className="text-danger">Required</span>: Valid email address (gmail.com, yahoo.com, outlook.com)</li>
              <li><code>phone</code> - Optional: Phone number</li>
              <li><code>role</code> - Optional: User, Admin, or Root (default: User)</li>
            </ul>
            <div className="alert alert-info py-2 small">
              <strong>Note:</strong> All rows will be validated first. If any row has errors, no users will be created. 
              Default passwords will be generated for imported users.
            </div>
          </div>

          <Form.Group className="mb-3">
            <Form.Label>Select CSV File:</Form.Label>
            <div className="d-flex align-items-center">
              <Form.Control
                type="file"
                ref={fileInputRef}
                accept=".csv,text/csv"
                onChange={handleFileChange}
                disabled={uploading}
              />
              {selectedFile && (
                <Button
                  variant="link"
                  className="ms-2 text-danger p-0"
                  onClick={handleClearFile}
                  disabled={uploading}
                >
                  <FaTimes />
                </Button>
              )}
            </div>
            {selectedFile && (
              <small className="text-muted mt-1 d-block">
                Selected: <strong>{selectedFile.name}</strong> ({(selectedFile.size / 1024).toFixed(2)} KB)
              </small>
            )}
          </Form.Group>

          {uploading && (
            <div className="mb-3">
              <ProgressBar animated now={100} label="Uploading and processing..." />
            </div>
          )}

          {importResult && (
            <Alert variant="success" className="mb-3">
              <div className="fw-bold mb-1">{success}</div>
              <small>
                Total rows processed: {importResult.totalRows}<br />
                Users created: {importResult.createdCount}
              </small>
            </Alert>
          )}

          {error && (
            <Alert variant="danger" className="mb-3">
              {error}
            </Alert>
          )}

          {validationErrors.length > 0 && (
            <div className="mt-3">
              <h6 className="mb-2">
                <Badge bg="danger">{validationErrors.length}</Badge> Row(s) with errors:
              </h6>
              <div className="table-responsive" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                <Table striped bordered hover size="sm">
                  <thead className="table-light sticky-top">
                    <tr>
                      <th>Row #</th>
                      <th>Field</th>
                      <th>Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {validationErrors.map((errorItem, idx) => (
                      errorItem.errors.map((fieldError, fieldIdx) => (
                        <tr key={`${idx}-${fieldIdx}`}>
                          <td className="fw-bold text-center">{errorItem.row}</td>
                          <td>
                            <Badge bg="warning" text="dark">
                              {getFieldDisplayName(fieldError.field)}
                            </Badge>
                          </td>
                          <td className="text-danger">{fieldError.message}</td>
                        </tr>
                      ))
                    ))}
                  </tbody>
                </Table>
              </div>
            </div>
          )}
        </Modal.Body>

        <Modal.Footer>
          <Button variant="secondary" onClick={handleClose} disabled={uploading}>
            Close
          </Button>
          <Button 
            variant="success" 
            onClick={handleImport} 
            disabled={!selectedFile || uploading}
          >
            {uploading ? 'Importing...' : 'Import Users'}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  )
}

export default Import
