import {readFileSync} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const origin='https://oceanoatlantico.rmpromotorainmobiliaria.com'
const folder='public/iv/showrooms/atlantico/'
const hash=buf=>createHash('sha256').update(buf).digest('hex')
const json=path=>JSON.parse(readFileSync(path))
const quote=value=>"'"+String(value).replaceAll("'","''")+"'"
const units=['101','102','201','202','301','302','401','402','501','502']
export function release(deployment,created) {
  assert.match(deployment,/^[\w.-]{4,80}$/)
  assert(Number.isSafeInteger(created)&&created>0)
  const project=json(folder+'project.json'),version=json('public/iv/package.json').version
  assert.equal(project.engine,version)
  assert.match(version,/^[a-zA-Z0-9.-]+$/)
  assert.deepEqual(project.tours.map(t=>t.id),['edificio',...units])
  const tours=project.tours.map((t,i)=>{
    const id=t.id,unit=i?'unit_'+id[0]+'_'+id:null
    assert.equal(t.ficha,i?'tour-'+id:'building-main')
    const thumb=folder.slice(7)+'portadas/'+id+'.webp'
    return {id:t.ficha,unit,also:id[0]==='5'?'unit_6_6'+id.slice(1):null,
      name:t.name,order:i,active:t.active===false?0:1,thumb,
      thumbnailHash:hash(readFileSync('public/'+thumb)),
      url:origin+'/recorridos/'+id+'?iv='+version+'&rev='+deployment,
      start:project.scenes.find(s=>s.id===t.start).media.panorama}
  })
  return {deployment,created,version,tours,code:hash(readFileSync('public/iv/app.js')),project:hash(readFileSync(folder+'project.json'))}
}
export function sql(m) {
  assert.deepEqual(m.tours.map(t=>t.id),['building-main',...units.map(id=>'tour-'+id)])
  const id=quote(m.deployment), rows=quote(JSON.stringify(m.tours)),v=quote(m.version)
  // El INSERT dispara todas las operaciones como una sola sentencia, también en D1.
  return `CREATE TABLE IF NOT EXISTS iv_releases (
    deployment TEXT PRIMARY KEY, version TEXT NOT NULL, created_ms INTEGER NOT NULL,
    published_at INTEGER NOT NULL, manifest TEXT NOT NULL, prior_tours TEXT NOT NULL, prior_units TEXT NOT NULL
  );
  CREATE TRIGGER IF NOT EXISTS iv_apply_v1 AFTER INSERT ON iv_releases BEGIN
    SELECT CASE WHEN EXISTS(SELECT 1 FROM iv_releases WHERE deployment<>NEW.deployment AND created_ms>=NEW.created_ms)
      THEN RAISE(ABORT,'Despliegue anterior o simultáneo') END;
    SELECT CASE WHEN EXISTS(
      SELECT 1 FROM json_each(NEW.manifest) AS j
      JOIN tours t ON t.id=json_extract(j.value,'$.id') OR t.unit_id=json_extract(j.value,'$.unit')
      WHERE t.deleted_at IS NOT NULL OR t.unit_id IS NOT json_extract(j.value,'$.unit')
         OR t.type<>CASE WHEN t.unit_id IS NULL THEN 'building' ELSE 'unit' END
    ) THEN RAISE(ABORT,'ID ambiguo o archivado') END;
    SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM tours WHERE id='building-main')
      AND EXISTS(SELECT 1 FROM tours WHERE type='building' AND deleted_at IS NULL)
      THEN RAISE(ABORT,'Revisar identificador del recorrido general') END;
    SELECT CASE WHEN (SELECT count(*) FROM units u JOIN json_each(NEW.manifest) j
      ON u.id IN(json_extract(j.value,'$.unit'),json_extract(j.value,'$.also'))
      WHERE u.deleted_at IS NULL AND u.identifier=substr(json_extract(j.value,'$.id'),6))<>12
      THEN RAISE(ABORT,'Falta una unidad o se modificó su correspondencia') END;
    SELECT CASE WHEN EXISTS(SELECT 1 FROM tours t JOIN json_each(NEW.manifest) j
      ON t.unit_id=json_extract(j.value,'$.also') WHERE t.deleted_at IS NULL)
      THEN RAISE(ABORT,'Recorrido adicional para un dúplex') END;
    INSERT INTO tours(id,title,thumbnail_url,type,target_url,unit_id,is_active,"order",created_at,updated_at)
      SELECT coalesce(t.id,json_extract(j.value,'$.id')),json_extract(j.value,'$.name'),
      json_extract(j.value,'$.thumb'),CASE WHEN json_extract(j.value,'$.unit') IS NULL THEN 'building' ELSE 'unit' END,
      json_extract(j.value,'$.url'),json_extract(j.value,'$.unit'),json_extract(j.value,'$.active'),json_extract(j.value,'$.order'),
      NEW.published_at,NEW.published_at FROM json_each(NEW.manifest) j
      LEFT JOIN tours t ON t.id=json_extract(j.value,'$.id') OR t.unit_id=json_extract(j.value,'$.unit')
      WHERE 1 ON CONFLICT(id) DO UPDATE SET target_url=excluded.target_url,
        thumbnail_url=excluded.thumbnail_url,is_active=excluded.is_active,updated_at=excluded.updated_at;
    UPDATE units SET tour_url=(SELECT CASE WHEN json_extract(j.value,'$.active')=1 THEN json_extract(j.value,'$.url') ELSE NULL END
      FROM json_each(NEW.manifest) j WHERE units.id IN(json_extract(j.value,'$.unit'),json_extract(j.value,'$.also'))),
      updated_at=NEW.published_at WHERE EXISTS(SELECT 1 FROM json_each(NEW.manifest) j WHERE units.id IN(json_extract(j.value,'$.unit'),json_extract(j.value,'$.also')));
  END;
  INSERT INTO iv_releases(deployment,version,created_ms,published_at,manifest,prior_tours,prior_units)
  SELECT ${id},${v},${m.created},unixepoch(),${rows},
    (SELECT json_group_array(json_object('id',id,'url',target_url,'thumbnail',thumbnail_url,'active',is_active,'updated',updated_at))
     FROM tours WHERE id='building-main' OR unit_id IN(SELECT json_extract(value,'$.unit') FROM json_each(${rows}))),
    (SELECT json_group_array(json_object('id',id,'url',tour_url,'updated',updated_at)) FROM units WHERE identifier IN('101','102','201','202','301','302','401','402','501','502'))
    WHERE NOT EXISTS(SELECT 1 FROM iv_releases WHERE deployment=${id});`
}

export function bundle(id=randomUUID(),created=Date.now()){
  const m=release(id,created)
  const query=sql(m), triggerAt=query.indexOf('CREATE TRIGGER'), insertAt=query.indexOf('INSERT INTO iv_releases(')
  assert(triggerAt>0 && insertAt>triggerAt)
  return {id,starts:m.tours.map(t=>t.start),table:query.slice(0,triggerAt).trim(),
    trigger:query.slice(triggerAt,insertAt).trim(),insert:query.slice(insertAt).trim()}
}
