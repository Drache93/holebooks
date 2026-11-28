// A stand-in for openlibrary.org and covers.openlibrary.org, so the
// end-to-end tests never need the network. playwright.config.ts starts it and
// points the app at it with HOLEBOOKS_OPENLIBRARY_URL.
//   /search.json?q=dune     two results, one with a cover
//   /search.json?q=offline  a 500, as if Open Library were down
//   /search.json?q=slow     one result, whose cover takes 1.5 seconds
//   anything else           no results
//   /b/id/<n>-M.jpg         a small PNG (cover 7: after 1.5 seconds)
import http from 'node:http'

const port = Number(process.env.PORT ?? 5199)
const base = `http://localhost:${port}`

// 2x3 PNG, teal.
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAEklEQVR4nGPgSRaBIAYMBlwKAPwXEsPFOUZJAAAAAElFTkSuQmCC',
	'base64'
)

export const DUNE = [
	{
		title: 'Dune',
		author_name: ['Frank Herbert'],
		isbn: ['9780441013593'],
		number_of_pages_median: 604,
		subject: ['Science fiction'],
		cover_i: 42
	},
	{ title: 'Dune Messiah', author_name: ['Frank Herbert'], number_of_pages_median: 256 }
]

export const SLOW = [{ title: 'Slow Boat', author_name: ['Ann Author'], cover_i: 7 }]

http
	.createServer((req, res) => {
		const url = new URL(req.url ?? '/', base)
		if (url.pathname === '/search.json') {
			const q = url.searchParams.get('q') ?? ''
			if (q === 'offline') {
				res.writeHead(500).end()
				return
			}
			const docs = q.toLowerCase().includes('dune') ? DUNE : q === 'slow' ? SLOW : []
			res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ docs }))
			return
		}
		if (url.pathname.startsWith('/b/')) {
			const send = () => res.writeHead(200, { 'content-type': 'image/png' }).end(PNG)
			if (url.pathname === '/b/id/7-M.jpg') setTimeout(send, 1500)
			else send()
			return
		}
		res.writeHead(404).end()
	})
	.listen(port, () => console.log(`fake Open Library on ${base}`))
