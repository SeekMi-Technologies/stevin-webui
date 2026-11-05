"""Copy existing backend permission content into the standalone UI preview.

Usage: python3 scripts/sync-permissions.py --backend ../Hidden_Layer_Internal [--check]
Reads Python AST and locale JSON without importing or executing the backend.
"""
import argparse
import ast
import json
from pathlib import Path


def snapshot(backend):
    root = backend / 'src/hidden_layer'
    registry = ast.parse((root / 'access/rbac.py').read_text())
    route = ast.parse((root / 'console/routers/permissions.py').read_text())
    locales = {lang: json.loads((root / f'console/locales/{lang}.json').read_text()) for lang in ('zh', 'en')}
    roles = ['viewer', 'member', 'admin', 'owner']
    permissions = {}
    constants = {'NONE': 'none', 'OWN': 'own', 'ALL': 'all'}
    def constant(node):
        return constants[node.id] if isinstance(node, ast.Name) else ast.literal_eval(node)
    for node in ast.walk(registry):
        if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Name) or node.func.id != 'Perm':
            continue
        pid, _, scoped = [ast.literal_eval(arg) for arg in node.args[:3]]
        seed = node.args[3]
        if seed.func.id == '_floor':
            minimum = roles.index(ast.literal_eval(seed.args[0]))
            values = {role: 'allow' if roles.index(role) >= minimum else 'deny' for role in roles}
        elif seed.func.id == '_scopes':
            values = dict(zip(roles, map(constant, seed.args)))
        else:
            raise ValueError('Unknown seed definition: ' + pid)
        def text(key):
            return {lang: data[key] for lang, data in locales.items()}
        assert pid not in permissions
        permissions[pid] = {'id': pid, 'scoped': scoped, 'label': text('perm.' + pid),
                            'description': text('perm.' + pid + '_d'),
                            'scopeHint': text('perm.' + pid + '_scope') if scoped else None,
                            'choices': ['none', 'own', 'all'] if scoped else ['allow', 'deny'], 'seed': values}
    sections_node = next(node for node in route.body if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == 'SECTIONS')
    sections = ast.literal_eval(sections_node.value)
    listed = [pid for _, _, ids in sections for pid in ids]
    assert len(listed) == len(set(listed)) and set(listed) == set(permissions)
    choice_keys = {'allow': 'perms.val.on', 'deny': 'perms.val.off', 'none': 'perms.seg.none', 'own': 'perms.seg.own', 'all': 'perms.seg.all'}
    return {'sources': ['src/hidden_layer/access/rbac.py', 'src/hidden_layer/console/routers/permissions.py', 'src/hidden_layer/console/locales/{zh,en}.json'],
            'roles': {role: {lang: data['role.' + role] for lang, data in locales.items()} for role in reversed(roles)},
            'values': {value: {lang: data[key] for lang, data in locales.items()} for value, key in choice_keys.items()},
            'sections': [{'id': sid, 'label': {lang: data['perms.sec.' + sid] for lang, data in locales.items()}, 'permissions': [permissions[pid] for pid in ids]} for sid, _, ids in sections]}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--backend', type=Path, required=True)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    content = json.dumps(snapshot(args.backend), ensure_ascii=False, indent=2) + '\n'
    target = Path(__file__).resolve().parents[1] / 'src/permissions-schema.json'
    if args.check:
        assert target.read_text() == content, 'Permission snapshot differs from the backend. Regenerate it.'
    else:
        target.write_text(content)
    print('Permission snapshot matches backend' if args.check else 'Generated backend permission snapshot')
