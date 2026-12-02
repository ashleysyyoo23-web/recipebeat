// Three.js module. Import applyMenuShaders and call applyMenuShaders(THREE, gltf.scene) after loading.
const settings = {
  "Enamel | sea glass": {
    "name": "Enamel | sea glass",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.12213877588510513,
        0.5088813304901123,
        0.44520118832588196,
        1.0
      ],
      "roughnessFactor": 0.14000000059604645,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.4000000059604645,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Kickboards": {
    "name": "Kickboards",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.05126945674419403,
        0.26635560393333435,
        0.2462013214826584,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Porcelain case": {
    "name": "Porcelain case",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.6299999952316284,
        0.6399999856948853,
        0.6299999952316284,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Leaf dark": {
    "name": "Leaf dark",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.08650045841932297,
        0.23839756846427917,
        0.05126945674419403,
        1.0
      ],
      "roughnessFactor": 0.47999998927116394,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.09000000357627869,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Leaf light": {
    "name": "Leaf light",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.28314873576164246,
        0.5149176716804504,
        0.061246052384376526,
        1.0
      ],
      "roughnessFactor": 0.47999998927116394,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.09000000357627869,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Chalk oven enclosure": {
    "name": "Chalk oven enclosure",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7699999809265137,
        0.7799999713897705,
        0.7599999904632568,
        1.0
      ],
      "roughnessFactor": 0.3499999940395355,
      "metallicFactor": 0.10999999940395355
    }
  },
  "Kitchen detail | Bloom": {
    "name": "Kitchen detail | Bloom",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.08437620848417282,
        0.12477181851863861,
        0.22322796285152435,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Calyx": {
    "name": "Kitchen detail | Calyx",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.0382043719291687,
        0.05780543014407158,
        0.10224173218011856,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | BerryLight": {
    "name": "Kitchen detail | BerryLight",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.577580451965332,
        0.07227185368537903,
        0.09758734703063965,
        1.0
      ],
      "roughnessFactor": 0.47999998927116394,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.09000000357627869,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Kitchen detail | Berry": {
    "name": "Kitchen detail | Berry",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.44520118832588196,
        0.0423114113509655,
        0.0666259378194809,
        1.0
      ],
      "roughnessFactor": 0.47999998927116394,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.09000000357627869,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Obsidian fascia": {
    "name": "Obsidian fascia",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.006000000052154064,
        0.007000000216066837,
        0.008999999612569809,
        1.0
      ],
      "roughnessFactor": 0.20000000298023224,
      "metallicFactor": 0.1599999964237213
    }
  },
  "Obsidian fascia.001": {
    "name": "Obsidian fascia.001",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.006000000052154064,
        0.007000000216066837,
        0.008999999612569809,
        1.0
      ],
      "roughnessFactor": 0.20000000298023224,
      "metallicFactor": 0.1599999964237213
    }
  },
  "Brushed nickel": {
    "name": "Brushed nickel",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.4969329833984375,
        0.6038273572921753,
        0.5840784311294556,
        1.0
      ],
      "roughnessFactor": 0.30000001192092896,
      "metallicFactor": 0.8399999737739563
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.05999999865889549,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Glazed ivory": {
    "name": "Glazed ivory",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        1.0,
        0.9473065137863159,
        0.8227857351303101,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Kitchen detail | Glaze": {
    "name": "Kitchen detail | Glaze",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7083757519721985,
        0.672443151473999,
        0.4793201684951782,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Collar": {
    "name": "Kitchen detail | Collar",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.38642942905426025,
        0.22696587443351746,
        0.0802198201417923,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Paper": {
    "name": "Kitchen detail | Paper",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.9046611785888672,
        0.8069522380828857,
        0.5711248517036438,
        1.0
      ],
      "roughnessFactor": 0.8500000238418579,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | LabelGold": {
    "name": "Kitchen detail | LabelGold",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.40724021196365356,
        0.23839756846427917,
        0.061246052384376526,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Herb": {
    "name": "Kitchen detail | Herb",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.13563333451747894,
        0.21952620148658752,
        0.11697066575288773,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Ink": {
    "name": "Kitchen detail | Ink",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.1384316086769104,
        0.07818742096424103,
        0.0382043719291687,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Honey": {
    "name": "Kitchen detail | Honey",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7011018991470337,
        0.34670406579971313,
        0.0382043719291687,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Tomato": {
    "name": "Kitchen detail | Tomato",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.5149176716804504,
        0.06480326503515244,
        0.03560131415724754,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Soy": {
    "name": "Kitchen detail | Soy",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.12743768095970154,
        0.045186202973127365,
        0.028426039963960648,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Maple | cut edge": {
    "name": "Maple | cut edge",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.5028864741325378,
        0.23839756846427917,
        0.08228270709514618,
        1.0
      ],
      "roughnessFactor": 0.4699999988079071,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.12999999523162842,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Saffron pulls": {
    "name": "Saffron pulls",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.9301108717918396,
        0.4125426113605499,
        0.020288562402129173,
        1.0
      ],
      "roughnessFactor": 0.2800000011920929,
      "metallicFactor": 0.25
    }
  },
  "Satin steel": {
    "name": "Satin steel",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.3100000023841858,
        0.3400000035762787,
        0.3700000047683716,
        1.0
      ],
      "roughnessFactor": 0.30000001192092896,
      "metallicFactor": 0.8399999737739563
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.05999999865889549,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Graphite gasket.001": {
    "name": "Graphite gasket.001",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.013000000268220901,
        0.014000000432133675,
        0.01600000075995922,
        1.0
      ],
      "roughnessFactor": 0.4699999988079071,
      "metallicFactor": 0.0
    }
  },
  "Obsidian glass": {
    "name": "Obsidian glass",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.017641954123973846,
        0.03310476616024971,
        0.03310476616024971,
        1.0
      ],
      "roughnessFactor": 0.14000000059604645,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.4000000059604645,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Shelf edges": {
    "name": "Shelf edges",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.20000000298023224,
        0.30000001192092896,
        0.4300000071525574,
        1.0
      ],
      "roughnessFactor": 0.2199999988079071,
      "metallicFactor": 0.46000000834465027
    }
  },
  "Vermilion enamel": {
    "name": "Vermilion enamel",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7304607629776001,
        0.04666508734226227,
        0.03071344457566738,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Warm porcelain": {
    "name": "Warm porcelain",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        1.0,
        0.8879231214523315,
        0.7011018991470337,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Pistachio 0": {
    "name": "Pistachio 0",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.5972017645835876,
        0.6653872728347778,
        0.2961382567882538,
        1.0
      ],
      "roughnessFactor": 0.4099999964237213,
      "metallicFactor": 0.0
    }
  },
  "Pistachio 1": {
    "name": "Pistachio 1",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.3915724754333496,
        0.5028864741325378,
        0.18782077729701996,
        1.0
      ],
      "roughnessFactor": 0.4099999964237213,
      "metallicFactor": 0.0
    }
  },
  "Warm ivory enamel": {
    "name": "Warm ivory enamel",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7900000214576721,
        0.7329999804496765,
        0.6600000262260437,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Graphite gasket": {
    "name": "Graphite gasket",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.013000000268220901,
        0.014000000432133675,
        0.01600000075995922,
        1.0
      ],
      "roughnessFactor": 0.4699999988079071,
      "metallicFactor": 0.0
    }
  },
  "Glacier interior": {
    "name": "Glacier interior",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.3499999940395355,
        0.46000000834465027,
        0.5899999737739563,
        1.0
      ],
      "roughnessFactor": 0.3199999928474426,
      "metallicFactor": 0.18000000715255737
    }
  },
  "Pistachio grout": {
    "name": "Pistachio grout",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.2462013214826584,
        0.28744083642959595,
        0.11443537473678589,
        1.0
      ],
      "roughnessFactor": 0.8299999833106995,
      "metallicFactor": 0.0
    }
  },
  "Crisper front": {
    "name": "Crisper front",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.10999999940395355,
        0.17000000178813934,
        0.25999999046325684,
        1.0
      ],
      "roughnessFactor": 0.23999999463558197,
      "metallicFactor": 0.30000001192092896
    }
  },
  "Warm ivory enamel.001": {
    "name": "Warm ivory enamel.001",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7900000214576721,
        0.7329999804496765,
        0.6600000262260437,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Control legends": {
    "name": "Control legends",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.2800000011920929,
        0.2800000011920929,
        0.27000001072883606,
        1.0
      ],
      "roughnessFactor": 0.3799999952316284,
      "metallicFactor": 0.3499999940395355
    }
  },
  "Maple | honey": {
    "name": "Maple | honey",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.8148465752601624,
        0.47353148460388184,
        0.1946178376674652,
        1.0
      ],
      "roughnessFactor": 0.4699999988079071,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.12999999523162842,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Apricot acrylic": {
    "name": "Apricot acrylic",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        1.0,
        0.31854677200317383,
        0.20507873594760895,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "emissiveFactor": [
      1.0,
      0.31854677200317383,
      0.20507873594760895
    ],
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      },
      "KHR_materials_emissive_strength": {
        "emissiveStrength": 0.47999998927116394
      }
    }
  },
  "Illuminated bevel": {
    "name": "Illuminated bevel",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        1.0,
        0.6653872728347778,
        0.1946178376674652,
        1.0
      ],
      "roughnessFactor": 0.20000000298023224,
      "metallicFactor": 0.0
    },
    "emissiveFactor": [
      1.0,
      0.6653872728347778,
      0.1946178376674652
    ],
    "extensions": {
      "KHR_materials_emissive_strength": {
        "emissiveStrength": 2.799999952316284
      }
    }
  },
  "Enamel | inset": {
    "name": "Enamel | inset",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.19120168685913086,
        0.6172065734863281,
        0.533276379108429,
        1.0
      ],
      "roughnessFactor": 0.28999999165534973,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.2800000011920929,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Apricot wallpaper": {
    "name": "Apricot wallpaper",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.9046611785888672,
        0.5088813304901123,
        0.28314873576164246,
        1.0
      ],
      "roughnessFactor": 0.8500000238418579,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Cap0": {
    "name": "Kitchen detail | Cap0",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.3967552185058594,
        0.21223075687885284,
        0.09305896610021591,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Cap1": {
    "name": "Kitchen detail | Cap1",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.3967552185058594,
        0.2158605009317398,
        0.04970656707882881,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Cap2": {
    "name": "Kitchen detail | Cap2",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.37123769521713257,
        0.045186202973127365,
        0.03189603239297867,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Cap3": {
    "name": "Kitchen detail | Cap3",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.04817182570695877,
        0.06301001459360123,
        0.05448027700185776,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Graphite dial": {
    "name": "Graphite dial",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.02800000086426735,
        0.029999999329447746,
        0.03200000151991844,
        1.0
      ],
      "roughnessFactor": 0.2800000011920929,
      "metallicFactor": 0.41999998688697815
    }
  },
  "Cotton | linen": {
    "name": "Cotton | linen",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        1.0,
        0.8962693810462952,
        0.672443151473999,
        1.0
      ],
      "roughnessFactor": 0.8500000238418579,
      "metallicFactor": 0.0
    }
  },
  "Cotton | lightcheck": {
    "name": "Cotton | lightcheck",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7991027235984802,
        0.7991027235984802,
        0.35640013217926025,
        1.0
      ],
      "roughnessFactor": 0.8500000238418579,
      "metallicFactor": 0.0
    }
  },
  "Cotton | lime": {
    "name": "Cotton | lime",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.5583403706550598,
        0.6038273572921753,
        0.09084171056747437,
        1.0
      ],
      "roughnessFactor": 0.8500000238418579,
      "metallicFactor": 0.0
    }
  },
  "Cotton | selvedge": {
    "name": "Cotton | selvedge",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.672443151473999,
        0.68668532371521,
        0.18782077729701996,
        1.0
      ],
      "roughnessFactor": 0.8500000238418579,
      "metallicFactor": 0.0
    }
  },
  "Smoked viewing glass": {
    "name": "Smoked viewing glass",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.041999999433755875,
        0.07400000095367432,
        0.12999999523162842,
        0.45
      ],
      "roughnessFactor": 0.14000000059604645,
      "metallicFactor": 0.0
    },
    "alphaMode": "BLEND",
    "doubleSided": true,
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.4000000059604645,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Kitchen detail | Toast": {
    "name": "Kitchen detail | Toast",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.5088813304901123,
        0.18116424977779388,
        0.027320891618728638,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Crust": {
    "name": "Kitchen detail | Crust",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.672443151473999,
        0.2961382567882538,
        0.05126945674419403,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Bake": {
    "name": "Kitchen detail | Bake",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.7991027235984802,
        0.4019777774810791,
        0.09989872574806213,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Crumb": {
    "name": "Kitchen detail | Crumb",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.8879231214523315,
        0.533276379108429,
        0.1946178376674652,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Butter": {
    "name": "Kitchen detail | Butter",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.9386857151985168,
        0.6514056324958801,
        0.16513219475746155,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Kitchen detail | Syrup": {
    "name": "Kitchen detail | Syrup",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.48514994978904724,
        0.14702726900577545,
        0.014443843625485897,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Dark smoked oven window": {
    "name": "Dark smoked oven window",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.026000000536441803,
        0.02800000086426735,
        0.029999999329447746,
        1.0
      ],
      "roughnessFactor": 0.14000000059604645,
      "metallicFactor": 0.0
    },
    "extensions": {
      "KHR_materials_clearcoat": {
        "clearcoatFactor": 0.4000000059604645,
        "clearcoatRoughnessFactor": 0.029999999329447746
      }
    }
  },
  "Coral stripe": {
    "name": "Coral stripe",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.8307698965072632,
        0.31854677200317383,
        0.15896083414554596,
        1.0
      ],
      "roughnessFactor": 0.4300000071525574,
      "metallicFactor": 0.0
    }
  },
  "Window daylight": {
    "name": "Window daylight",
    "pbrMetallicRoughness": {
      "baseColorFactor": [
        0.5711248517036438,
        0.7835378050804138,
        0.7529422044754028,
        1.0
      ],
      "roughnessFactor": 0.30000001192092896,
      "metallicFactor": 0.0
    },
    "emissiveFactor": [
      0.5711248517036438,
      0.7835378050804138,
      0.7529422044754028
    ],
    "extensions": {
      "KHR_materials_emissive_strength": {
        "emissiveStrength": 0.5
      }
    }
  }
};

export function applyMenuShaders(THREE, scene) {
  const updated = new Set();
  scene.traverse(object => {
    if (!object.isMesh) return;
    for (const material of [].concat(object.material)) {
      if (!material || updated.has(material) || !material.isMeshStandardMaterial) continue;
      const preset = settings[material.name];
      if (!preset) continue;
      const pbr = preset.pbrMetallicRoughness;
      const [r, g, b, alpha] = pbr.baseColorFactor;
      material.color.setRGB(r, g, b);
      material.opacity = alpha;
      material.transparent = preset.alphaMode === 'BLEND';
      material.roughness = pbr.roughnessFactor;
      material.metalness = pbr.metallicFactor;
      const coat = preset.extensions?.KHR_materials_clearcoat;
      if (material.isMeshPhysicalMaterial && coat) {
        material.clearcoat = coat.clearcoatFactor;
        material.clearcoatRoughness = coat.clearcoatRoughnessFactor;
      }
      material.emissive.fromArray(preset.emissiveFactor ?? [0, 0, 0]);
      material.emissiveIntensity = preset.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1;
      material.needsUpdate = true;
      updated.add(material);
    }
  });
  return updated.size;
}
