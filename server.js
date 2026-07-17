import express from 'express'
import cors from 'cors'
import fs from 'fs'
import path from 'path'

const app = express()
const PORT = 3001

app.use(cors())
app.use(express.json({ limit: '50mb' }))

const filePath = decodeURIComponent(new URL(import.meta.url).pathname)
const __dirname = filePath.replace(/^\/([A-Za-z]:)/, '$1').replace(/\//g, '\\').replace(/\\server\.js$/, '')
console.log('__dirname:', __dirname)

const imagesDir = path.join(__dirname, 'images')
console.log('imagesDir:', imagesDir)

if (!fs.existsSync(imagesDir)) {
  console.log('Creating images directory...')
  fs.mkdirSync(imagesDir, { recursive: true })
}

app.post('/api/save-image', (req, res) => {
  try {
    const { dataUrl, fileName } = req.body
    
    console.log('Received save-image request:', fileName)
    
    if (!dataUrl || !fileName) {
      return res.status(400).json({ error: '缺少必要参数' })
    }

    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '')
    const buffer = Buffer.from(base64Data, 'base64')
    console.log('Buffer size:', buffer.length)
    
    const filePath = path.join(imagesDir, fileName)
    console.log('Writing to:', filePath)
    
    fs.writeFileSync(filePath, buffer)
    console.log('Write successful')
    
    res.json({ 
      success: true, 
      filePath: filePath,
      size: buffer.length
    })
  } catch (error) {
    console.error('Save error:', error)
    res.status(500).json({ error: error.message })
  }
})

app.get('/api/images', (req, res) => {
  try {
    const files = fs.readdirSync(imagesDir)
      .filter(file => file.endsWith('.png'))
      .map(file => ({
        name: file,
        path: `/images/${file}`,
        size: fs.statSync(path.join(imagesDir, file)).size
      }))
    res.json(files)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.use('/images', express.static(imagesDir))
app.use(express.static(path.join(__dirname, 'dist')))

app.get(/^\/.*$/, (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'))
})

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://localhost:${PORT}`)
  console.log(`Server running on http://0.0.0.0:${PORT}`)
  console.log(`Images saved to: ${imagesDir}`)
})