const router = require('express').Router()
const usersController = require('../controllers/user')
const requireAuth = require('../middleware/requireAuth')
const requireRoles = require('../middleware/requireRoles')
const ROLES_LIST = require('../config/rolesList')
const upload = require('../middleware/upload')

router.use(requireAuth)
router.use(requireRoles([ROLES_LIST.Root, ROLES_LIST.Admin]))

router.route('/')
    .get(usersController.getAll)
    .post(usersController.create)
    .patch(usersController.update)

router.post('/import', upload.single('csvFile'), usersController.importCSV)

router.route('/:id')
    .delete(usersController.delete)

module.exports = router