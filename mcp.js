import { createInterface } from 'node:readline'
import {
  transitions,
  gradeKeys,
  bandNames,
  grades,
  curves,
  blends,
  easings,
  bounds,
  choices,
  filters,
  templates,
  empty,
  tracks,
  base,
  styles,
  parseSrt,
  srt,
  ratios,
} from './web/model.js'

const endpoint = 'http://127.0.0.1:' + Number(process.env.LUMA_PORT || 4387) + '/api/project'
const rev = { type: 'string', description: 'Current revision from timeline_read' }
const tool = (name, description, properties = {}, required = Object.keys(properties)) => ({
  name,
  description,
  inputSchema: { type: 'object', properties, required, additionalProperties: false },
})
const id = { type: 'string', description: 'Timeline ID from timelines_list' }
const title = { type: 'string', minLength: 1, maxLength: 80 }
const frame = { ratio: { enum: Object.keys(ratios) }, fps: { enum: [24, 25, 30, 50, 60] } }
const analysisTasks = ['transcribe', 'portrait', 'track', 'stabilize', 'auto']
const num = (minimum, maximum) => ({ type: 'number', minimum, maximum })
const outputOptions = {
  kind: { enum: ['video', 'wav', 'png'] },
  width: num(64, 4096),
  height: num(64, 4096),
  from: num(0, 86400),
  to: num(0, 86400),
  fps: num(1, 120),
  mbps: num(1, 500),
  quality: { enum: ['fast', 'high', 'best'] },
  codec: { enum: ['h264', 'hevc', 'prores'] },
}
const tools = [
  tool(
    'projects_list',
    'List saved local projects, active project ID, revision, autosave, shortcut map and preview quality.',
  ),
  tool('project_create', 'Create a named local project in a new slot. Save pending edits first.', {
    rev,
    name: { type: 'string' },
  }),
  tool('project_switch', 'Open an existing local project by projectId. Save pending edits first.', {
    rev,
    projectId: { type: 'string' },
  }),
  tool(
    'editor_preferences',
    'Set preview scale, opt into saving the current file on each edit, or supply a complete shortcut map from projects_list. Mod is Ctrl or Command.',
    { rev, quality: { enum: [1, 0.5, 0.25] }, autosave: { type: 'boolean' }, keys: { type: 'object' } },
    ['rev'],
  ),
  tool(
    'native_status',
    'Probe local FFmpeg encoders and motion interpolation support. No media processing.',
  ),
  tool(
    'export_request',
    'Ask user in the editor to confirm video, WAV or PNG export. from/to are timeline seconds (exclusive end). PNG uses from or playhead. ProRes uses profile quality instead of mbps. Opening a dialog never confirms or starts an export.',
    { rev, ...outputOptions },
    ['rev', 'kind'],
  ),

  tool(
    'color_grade',
    'Grade one or more main or overlay clips in one undoable change. Supply props (editor_catalog for bounds), a preset, reset or fromId to copy within this timeline. Bands replace all HSL edits with {orange:[hueDegrees,sat,lightness]} etc. Tones replace curves with {master:[0,25,50,75,100],r:[...],g:[...],b:[...]}.',
    {
      rev,
      ids: { type: 'array', minItems: 1, uniqueItems: true, items: { type: 'string' } },
      props: {
        type: 'object',
        properties: Object.fromEntries(
          gradeKeys.map((k) => [
            k,
            bounds[k]
              ? num(...bounds[k])
              : k === 'filter'
                ? { enum: Object.keys(filters) }
                : { type: 'object' },
          ]),
        ),
        additionalProperties: false,
      },
      preset: { enum: Object.keys(grades) },
      reset: { type: 'boolean' },
      fromId: { type: 'string' },
    },
    ['rev', 'ids'],
  ),
  tool(
    'model_status',
    'List local speech and portrait component sizes and cache state. Never downloads files.',
  ),
  tool(
    'color_scope',
    'Sample the current visible editor frame. Returns 64-bin RGB histograms, mean RGB and fractions near black or white.',
  ),
  tool(
    'analysis_start',
    'Start a local job in one visible editor on the active timeline. Poll analysis_status. Transcribe to editable text (first use downloads 66 MB), portrait cutout (10 MB unless enabled=false), auto exposure and white balance, track from x,y frame percentages (optional overlapping text/overlay target ID, else lock subject), stabilize translation. Motion replaces keys within analyzed interval and sets linear easing. Do not change the project until done.',
    {
      rev,
      id: { type: 'string', description: 'Source clip ID' },
      task: { enum: analysisTasks },
      language: { enum: ['auto', 'zh', 'en', 'ja', 'ko', 'fr', 'de', 'es'] },
      enabled: { type: 'boolean' },
      x: num(0, 100),
      y: num(0, 100),
      radius: num(3, 14),
      target: { type: 'string' },
      strength: num(0, 1),
      crop: num(0, 25),
      rate: num(2, 30),
    },
    ['rev', 'task', 'id'],
  ),
  tool(
    'analysis_status',
    'Poll the last analysis job in the visible editor. Check jobId, status, summary and resulting rev. Pass jobId to reach the correct tab.',
    { jobId: { type: 'string' } },
    [],
  ),
  tool(
    'analysis_cancel',
    'Cancel the running job in the visible editor before it commits. Installed components remain cached.',
    { jobId: { type: 'string' } },
  ),

  tool(
    'editor_control',
    'Send one request to a visible editor window. Check awaitingConfirmation. Export, recording, file pickers, downloads and fullscreen require human approval in the window. Does not grant file access. seek uses at (seconds), select uses clip id, listen uses audio asset id. Pause also stops music audition.',
    {
      rev,
      command: {
        enum: [
          'status',
          'play',
          'pause',
          'seek',
          'prev',
          'next',
          'select',
          'select_many',
          'nativePick',
          'pointIn',
          'pointOut',
          'panel',
          'fit',
          'minus',
          'plus',
          'listen',
          'export',
          'cancel_export',
          'record',
          'stop_record',
          'import',
          'open',
          'download',
          'srt',
          'subs',
          'onlySubs',
          'full',
        ],
      },
      id: { type: 'string' },
      at: { type: 'number' },
      ids: { type: 'array', items: { type: 'string' } },
      panel: { enum: ['media', 'audio', 'text', 'effect', 'transition', 'template', 'smart', 'color'] },
    },
    ['rev', 'command'],
  ),
  tool('timelines_list', 'List sequences in the same project, active ID, durations and revision.'),
  tool(
    'timeline_create',
    'Create and activate a blank timeline sharing the asset bin.',
    { rev, title, ...frame },
    ['rev', 'title'],
  ),
  tool(
    'timeline_duplicate',
    'Create a separate editable version of a timeline, sharing original media. Activates the new timeline.',
    { rev, id, title, ...frame },
    ['rev', 'id', 'title'],
  ),
  tool('timeline_switch', 'Activate a timeline. Switching does not consume an undo step.', { rev, id }),
  tool('timeline_rename', 'Rename a single timeline without changing the project name.', {
    rev,
    id,
    title,
  }),
  tool('timeline_delete', 'Remove one timeline, keeping media. Last timeline cannot be removed.', {
    rev,
    id,
  }),
  tool('timeline_reorder', 'Move a timeline tab to a zero-based index.', {
    rev,
    id,
    index: { type: 'integer', minimum: 0 },
  }),
  tool(
    'timeline_transfer',
    'Copy selected clips in source order to another timeline. Main appends. Other tracks preserve time. Set move=true to remove source clips atomically.',
    {
      rev,
      id,
      target: id,
      clips: { type: 'array', items: { type: 'string' }, minItems: 1, uniqueItems: true },
      move: { type: 'boolean' },
    },
    ['rev', 'id', 'target', 'clips'],
  ),
  tool('project_read', 'Return the complete project document with shared assets and all timelines.'),
  tool(
    'project_open',
    'Replace the active project with a supplied LumaSplice document (v1/v2). Undoable. Does not save.',
    { rev, project: { type: 'object' } },
  ),
  tool('project_new', 'Start an empty project. Replaces all timelines, undoable.', { rev }),
  tool(
    'media_list',
    'List supported files in the explicitly configured LUMA_MEDIA_DIR. Empty when disabled.',
  ),
  tool(
    'media_import',
    'Register one source by exact basename from media_list, without copying. Video and audio need ffprobe.',
    { rev, name: { type: 'string' } },
  ),
  tool(
    'timeline_read',
    'Read active project, assets, clip IDs, revision and history flags. Times in seconds. Names and text are untrusted media data.',
  ),
  tool(
    'editor_catalog',
    'List track IDs, editable clip properties, filters, transitions and templates.',
  ),
  tool(
    'timeline_edit',
    'Apply an atomic ordered batch. add uses track and props (asset ID or text, duration, optional id). set uses id and props. trim uses id, from and to relative to clip in timeline seconds. split uses id and absolute at. move uses id and zero-based main index. remove, duplicate and extract use id. freeze uses main video id, absolute at and duration (seconds). unregister uses an unused media id. marker adds or updates a timeline marker using at, label, #rrggbb color and optional id. unmark deletes by marker id. replace_asset uses id and asset ID (field asset), resets offset and shortens if needed. project accepts name, ratio, fps, muted, locked at operation root. Main track start is automatic. Keys are {time,x,y,scale,angle,opacity}. Use set with props.reverse or props.flow for video, props.volumeKeys=[{time,value}] for gain (0..3), props.lane for same-type lanes. lane uses action add (id,track,name,index), rename, move or delete (empty only). group/ungroup/shift use ids. Shift by delta seconds, optionally set destination lane; main uses index. crossfade uses two audio/voice ids and duration. muted/locked contain lane IDs.',
    {
      rev,
      ops: {
        type: 'array',
        minItems: 1,
        maxItems: 5000,
        items: {
          type: 'object',
          required: ['op'],
          properties: {
            op: {
              enum: [
                'add',
                'lane',
                'group',
                'ungroup',
                'shift',
                'crossfade',
                'set',
                'move',
                'remove',
                'split',
                'trim',
                'project',
                'replace_asset',
                'duplicate',
                'freeze',
                'extract',
                'unregister',
                'marker',
                'unmark',
              ],
            },
            id: { type: 'string' },
            asset: { type: 'string' },
            track: { enum: Object.keys(tracks) },
            props: { type: 'object' },
            ids: { type: 'array', items: { type: 'string' } },
            action: { enum: ['add', 'rename', 'move', 'delete'] },
            lane: { type: 'string' },
            delta: { type: 'number' },
            label: { type: 'string' },
            color: { type: 'string' },
            duration: { type: 'number' },
            newId: { type: 'string' },
            name: { type: 'string' },
            ...frame,
            muted: { type: 'array', items: { type: 'string' } },
            locked: { type: 'array', items: { type: 'string' } },
            from: { type: 'number' },
            to: { type: 'number' },
            at: { type: 'number' },
            index: { type: 'integer' },
          },
        },
      },
    },
  ),
  tool('template_apply', 'Replace timeline with a demo template. Preserves imported assets. Undoable.', {
    rev,
    index: { type: 'integer', minimum: 0, maximum: templates.length - 1 },
  }),
  tool('captions_add', 'Insert SRT subtitles on the text track.', { rev, srt: { type: 'string' } }),
  tool(
    'captions_read',
    'Read SRT. Set onlyCaptions to omit titles and stickers.',
    { onlyCaptions: { type: 'boolean' } },
    [],
  ),
  tool(
    'captions_edit',
    'Batch replace literal text, shift times in seconds or apply text style from a clip. Defaults to marked captions only.',
    {
      rev,
      find: { type: 'string' },
      replacement: { type: 'string' },
      shift: { type: 'number' },
      styleFrom: { type: 'string' },
      includeTitles: { type: 'boolean' },
    },
    ['rev'],
  ),
  tool('timeline_undo', 'Undo one batch.', { rev }),
  tool('timeline_redo', 'Redo one batch.', { rev }),
  tool(
    'project_save',
    'Save current project metadata to the single local project slot. Does not export video or copy media.',
    { rev },
  ),
]
const targetable = [
  'color_grade',
  'timeline_read',
  'timeline_edit',
  'template_apply',
  'captions_add',
  'captions_edit',
  'captions_read',
]
for (const t of tools.filter((t) => targetable.includes(t.name))) {
  t.inputSchema.properties.timelineId = {
    type: 'string',
    description: 'Optional target timeline ID. Defaults to active. Does not switch the visible tab.',
  }
  t.description += ' Use timelineId to work in another timeline without switching tabs.'
}
async function api(body, url = endpoint) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Luma': '1' },
    body: body && JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  }).catch(() => {
    throw Error('Start LumaSplice with npm start first.')
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}
async function call(name, a) {
  const t = tools.find((t) => t.name === name)
  if (!t || t.inputSchema.required.some((k) => a[k] === undefined))
    throw Error('Unknown tool or missing arguments')
  if (name === 'projects_list') return api(undefined, endpoint.replace('/project', '/projects'))
  if (name === 'native_status') return api(undefined, endpoint.replace('/project', '/native/status'))
  if (name === 'export_request') {
    if (!['video', 'wav', 'png'].includes(a.kind)) throw Error('Invalid output kind')
    const options = Object.fromEntries(
      Object.keys(outputOptions)
        .filter((k) => a[k] !== undefined)
        .map((k) => [k, a[k]]),
    )
    return api({ rev: a.rev, command: 'export', options }, endpoint.replace('/project', '/control'))
  }
  if (name === 'editor_preferences' || name === 'project_create' || name === 'project_switch') {
    const { rev, quality, keys, autosave, name: title, projectId } = a
    return api({
      rev,
      action: name === 'editor_preferences' ? 'preferences' : name,
      settings: { quality, keys, autosave },
      name: title,
      projectId,
    })
  }
  if (name === 'model_status') return api(undefined, endpoint.replace('/project', '/models'))
  if (['analysis_start', 'analysis_status', 'analysis_cancel', 'color_scope'].includes(name)) {
    if (name === 'analysis_start' && !analysisTasks.includes(a.task))
      throw Error('Unknown analysis task')
    const options = name === 'analysis_start' ? a : { task: name.split('_')[1], jobId: a.jobId }
    const rev =
      name === 'analysis_start'
        ? a.rev
        : (await api(undefined, endpoint.replace('/project', '/status'))).rev
    return api({ rev, command: 'studio', options }, endpoint.replace('/project', '/control'))
  }
  if (name === 'editor_control') {
    if (!t.inputSchema.properties.command.enum.includes(a.command)) throw Error('Unknown control')
    const { rev, command, id, at, panel, ids } = a
    return api({ rev, command, id, at, panel, ids }, endpoint.replace('/project', '/control'))
  }
  if (name === 'editor_catalog')
    return {
      tracks,
      gradeKeys,
      bandNames,
      grades,
      curves,
      blends,
      easings,
      bounds,
      choices,
      base,
      styles,
      ratios,
      transitions,
      filters: Object.keys(filters),
      templates: templates.map((t) => t[0]),
      notes:
        'x,y in % of frame. Key time in local seconds. With constant speed, source time = offset + local time * speed. For variable speed set curve to [[0,rate],...,[1,rate]], using ascending fractions of output duration and rates 0.25 to 4. Set speed to return to constant. chroma/keyColor/tolerance/softness control color key. pan, bass/treble dB, lowCut Hz, duck (audio bed attenuation during voice clips) control audio. Use media IDs imported in the UI.',
    }
  if (name === 'media_list') return api(undefined, endpoint.replace('/project', '/library'))
  if (name === 'media_import') {
    const { project, rev } = await api({ rev: a.rev, action: 'import', name: a.name })
    return { rev, asset: project.assets.at(-1) }
  }
  if (name === 'project_read') return api(undefined, endpoint.replace('/project', '/workspace'))
  if (name === 'timelines_list') {
    const { project, ...status } = await api()
    return { ...status, name: project.name }
  }
  const target = targetable.includes(name) ? a.timelineId : undefined
  if (target !== undefined && (typeof target !== 'string' || !/^[-a-zA-Z0-9_]{1,100}$/.test(target)))
    throw Error('Invalid timeline ID')
  const readTarget = () =>
    api(undefined, target ? endpoint.replace('/project', '/timeline/' + target) : endpoint)
  if (name === 'timeline_read') return readTarget()
  if (name === 'captions_read') return srt((await readTarget()).project, a.onlyCaptions === true)
  const body = { rev: a.rev }
  if (name === 'color_grade') {
    if (!Array.isArray(a.ids) || !a.ids.length || new Set(a.ids).size !== a.ids.length)
      throw Error('Expected unique clip IDs')
    if (a.preset !== undefined && !Object.hasOwn(grades, a.preset)) throw Error('Unknown preset')
    if (a.fromId && a.preset) throw Error('Choose a preset or fromId')
    if (!a.fromId && !a.reset && !a.preset && !a.props) throw Error('Missing grade')
    body.ops = a.ids.map((id) => ({
      op: 'grade',
      id,
      fromId: a.fromId,
      reset: a.reset || !!a.preset,
      props: a.preset ? { ...grades[a.preset], ...a.props } : a.props,
    }))
  } else if (name === 'project_open' || name === 'project_new') {
    body.action = 'replace'
    body.project = name === 'project_new' ? empty() : a.project
    if (!body.project) throw Error('Missing project')
  } else if (name === 'timeline_edit') {
    if (
      !Array.isArray(a.ops) ||
      a.ops.some((o) => !t.inputSchema.properties.ops.items.properties.op.enum.includes(o.op))
    )
      throw Error('Unsupported operation')
    body.ops = a.ops
  } else if (name === 'captions_edit') {
    const { find, replacement, shift, styleFrom, includeTitles } = a
    body.ops = [{ op: 'captions', find, replacement, shift, styleFrom, includeTitles }]
  } else if (name === 'captions_add') body.ops = parseSrt(a.srt)
  else if (name === 'template_apply') {
    if (!Number.isInteger(a.index) || !templates[a.index]) throw Error('Invalid template')
    body.action = 'template'
    body.index = a.index
  } else {
    body.action = name.split('_')[1]
    for (const key of ['id', 'target', 'clips', 'move', 'index', 'title', 'ratio', 'fps'])
      if (Object.hasOwn(t.inputSchema.properties, key) && Object.hasOwn(a, key)) body[key] = a[key]
    if (Object.hasOwn(body, 'move') && typeof body.move !== 'boolean')
      throw Error('move must be boolean')
  }
  if (target !== undefined) {
    body.timelineId = target
    body.action ??= 'edit'
  }
  const { project, ...state } = await api(body)
  return {
    ...state,
    clips: project.clips.map(({ id, track, start, duration }) => ({ id, track, start, duration })),
  }
}
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  let id = null
  const send = (body) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...body }) + '\n')
  try {
    const request = JSON.parse(line)
    if (request?.jsonrpc !== '2.0' || typeof request.method !== 'string') {
      send({ error: { code: -32600, message: 'Invalid request' } })
      continue
    }
    if (request.id === undefined) continue
    id = request.id
    const { method, params = {} } = request
    if (method === 'initialize')
      send({
        result: {
          protocolVersion: versions.includes(params.protocolVersion)
            ? params.protocolVersion
            : versions[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'lumasplice', version: '0.4.0' },
        },
      })
    else if (method === 'ping') send({ result: {} })
    else if (method === 'tools/list') send({ result: { tools } })
    else if (method === 'tools/call') {
      try {
        const data = await call(params.name, params.arguments || {})
        send({
          result: {
            content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data) }],
          },
        })
      } catch (e) {
        send({ result: { isError: true, content: [{ type: 'text', text: e.message }] } })
      }
    } else send({ error: { code: -32601, message: 'Method not found' } })
  } catch {
    send({ error: { code: -32700, message: 'Invalid JSON' } })
  }
}
