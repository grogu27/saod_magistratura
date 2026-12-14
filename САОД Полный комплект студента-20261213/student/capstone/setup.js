/* SCORM 1.2 bootstrap for the same activity in Moodle and standalone mode. */
window.Course = {modules:[{id:"05-ann"}]};
window.SCORM_MODULE = location.pathname.includes("/mod_scorm/") || location.pathname.includes("/mod/scorm/");
