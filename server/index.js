import app from './app.js'

const PORT = process.env.API_PORT || 4141

app.listen(PORT, () => {
  console.log(`A. Cost Tracker API en http://localhost:${PORT}`)
})
