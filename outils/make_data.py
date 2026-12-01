import json
E = json.load(open('eclate.json'))
F = [
 ('P01','01','Clavette',"Assure la transmission du couple entre l'arbre moteur et un élément monté sur celui-ci, comme une poulie.","Acier.","Liaison arbre-moyeu et transmission mécanique.","Clavette 10 × 8 × 70"),
 ('P02','02','Flasque avant',"Ferme la partie avant du moteur, supporte le roulement et participe au centrage du rotor.","Fonte ou alliage d'aluminium.","Assemblage mécanique, centrage et guidage en rotation.","Flasque côté accouplement"),
 ('P03','03','Roulement avant',"Guide l'arbre en rotation et réduit les frottements entre les parties fixes et mobiles.","Acier à roulements.","Liaison pivot, frottement et guidage en rotation.","Roulement à billes 6308-2RS"),
 ('P04','04','Arbre moteur',"Transmet le couple et la puissance mécanique du rotor vers la machine entraînée.","Acier.","Couple mécanique, vitesse de rotation et puissance mécanique.","Arbre en acier C45"),
 ('P05','05','Circuit magnétique du rotor',"Canalise le flux magnétique et participe à la production du couple électromagnétique.","Tôles d'acier électrique isolées entre elles.","Circuit magnétique, induction électromagnétique et pertes par courants de Foucault.","Paquet de tôles du rotor"),
 ('P06','06','Barres rotoriques',"Sont parcourues par des courants induits qui contribuent à la production du couple électromagnétique.","Aluminium ou cuivre.","Induction électromagnétique et loi de Lenz.","28 barres en aluminium injecté"),
 ('P07','07','Anneaux de court-circuit',"Relient les barres rotoriques à leurs extrémités pour former un circuit électrique fermé appelé cage d'écureuil.","Aluminium ou cuivre.","Constitution du rotor à cage et circulation des courants induits.","2 anneaux avec ailettes + masselottes d'équilibrage"),
 ('P08','08','Circuit magnétique du stator',"Canalise le flux magnétique créé par les bobinages et comporte des encoches qui accueillent les conducteurs.","Tôles d'acier électrique isolées entre elles.","Circuit magnétique, flux magnétique et réduction des courants de Foucault.","Paquet de tôles, 36 encoches"),
 ('P09','09','Bobinage statorique',"Produit un champ magnétique tournant lorsqu'il est alimenté par un système électrique triphasé.","Conducteurs en cuivre isolés.","Courant alternatif triphasé, champ tournant et vitesse de synchronisme.","Bobinage triphasé, isolants, frettage, 6 fils de sortie"),
 ('P10','10','Carcasse',"Protège les composants internes, supporte le stator et facilite l'évacuation de la chaleur.","Fonte ou alliage d'aluminium.","Structure mécanique, protection et dissipation thermique.","Carcasse à ailettes en fonte, pattes (forme B3)"),
 ('P11','11','Roulement arrière',"Supporte l'arbre à l'arrière du moteur et contribue à son guidage en rotation.","Acier à roulements.","Liaison pivot et maintien de l'axe de rotation.","Roulement à billes 6208-2RS"),
 ('P12','12','Flasque arrière',"Ferme la partie arrière du moteur, supporte le roulement arrière et participe au centrage du rotor.","Fonte ou alliage d'aluminium.","Assemblage, centrage et guidage mécanique.","Flasque côté ventilateur"),
 ('P13','13','Ventilateur',"Génère un flux d'air qui refroidit la surface extérieure du moteur pendant son fonctionnement.","Plastique technique ou métal.","Pertes énergétiques, échauffement et refroidissement.","Ventilateur en polyamide"),
 ('P14','14','Capot du ventilateur',"Protège l'utilisateur contre le contact avec le ventilateur et contribue à orienter le flux d'air.","Acier ou plastique technique.","Sécurité mécanique et ventilation.","Capot en tôle d'acier perforée"),
 ('P15','15','Boîte à bornes',"Protège les connexions électriques reliant le moteur au réseau d'alimentation.","Métal ou polymère.","Alimentation électrique et protection des connexions.","Boîte en aluminium, joints, couvercle, presse-étoupe, câble 4G2,5"),
 ('P16','16','Plaque à bornes',"Permet le raccordement des extrémités des enroulements statoriques à l'alimentation électrique.","Support isolant et bornes conductrices métalliques.","Alimentation triphasée et identification des six bornes U1, V1, W1, U2, V2 et W2.","6 goujons M6 en laiton + borne de terre (PE)"),
 ('P17','17','Barrettes de couplage',"Relient les bornes du moteur pour réaliser un couplage étoile ou triangle adapté à la tension d'alimentation et aux caractéristiques du moteur.","Cuivre ou laiton.","Couplages étoile (Y) et triangle (Δ).","Barrettes en laiton, placées en TRIANGLE"),
 ('P18','18','Plaque signalétique',"Indique les caractéristiques nominales du moteur : puissance, tension, courant, fréquence et vitesse de rotation.","Support métallique ou polymère imprimé.","Lecture des caractéristiques nominales et choix d'un moteur électrique.","4 kW · Δ 400 V / Y 690 V · 1440 tr/min"),
]
pieces = []
for (pid, num, name, role, mat, cours, modele) in F:
    pieces.append({'id': pid, 'num': num, 'name': name, 'role': role, 'material': mat, 'courseLink': cours,
                   'model': modele, 'drawing': 'dessins/%s.png' % pid, 'drawingSvg': 'dessins/%s.svg' % pid,
                   'source': 'Fiche : plan ChatGPT (30/11/2026). Dessin : ' + ('schéma de cours' if pid in ('P17', 'P18') else 'coupe du modèle 3D' + (' + schéma de cours' if pid in ('P06', 'P07', 'P09', 'P16') else '')),
                   'validationStatus': 'provisoire', 'nodes': [n['id'] for n in E['groupes'][pid]],
                   'explode': {n['id']: n['eclate'] for n in E['groupes'][pid]}})
pieces.append({'id': 'PV', 'num': '+', 'name': 'Fixations et étanchéité',
               'role': "Maintiennent les pièces en place (circlips, tiges de montage, boulons de pied) et protègent les roulements (joint V-ring, rondelle ondulée).",
               'material': 'Acier, acier à ressort, caoutchouc.', 'courseLink': 'Assemblage, liaisons et étanchéité.',
               'model': 'Circlips, rondelle ondulée, joint V-ring, 4 tiges M8, boulons de pied M10', 'drawing': None, 'drawingSvg': None,
               'source': "Regroupement prévu par le plan (vis et éléments de fixation)", 'validationStatus': 'provisoire',
               'nodes': [n['id'] for n in E['groupes']['PV']], 'explode': {n['id']: n['eclate'] for n in E['groupes']['PV']}})
pieces.append({'id': 'E', 'num': 'E', 'name': 'Entrefer', 'zone': True,
               'role': 'Espace qui sépare le stator et le rotor : il permet la rotation sans contact mécanique et le passage du flux magnétique entre les deux parties.',
               'material': 'Air.', 'courseLink': 'Circuit magnétique et induction électromagnétique.',
               'model': 'Rayon rotor 67,6 mm · alésage stator 68,0 mm → ≈ 0,4 mm', 'drawing': 'dessins/E.png', 'drawingSvg': 'dessins/E.svg',
               'source': 'Rayons mesurés sur le modèle 3D + schéma explicatif', 'validationStatus': 'provisoire', 'nodes': [], 'explode': {}})
out = {'version': '1.0', 'date': '2026-11-30', 'statut': 'Contenu provisoire — à valider par Pr. Said Najah',
       'modele': 'modeles/moteur_inducta.glb', 'modeleSource': E['source'],
       'decalageEclate': E['decalage_eclate'], 'tailleMonte': [abs(x) for x in E['taille_monte']],
       'tailleEclate': [abs(x) for x in E['taille_eclate']], 'entrefer': E['entrefer'], 'pieces': pieces}
json.dump(out, open('../data/pieces.json', 'w'), ensure_ascii=False, indent=1)
print(len(pieces), 'éléments')
