"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_procedure_documents.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_alternate_component_substitution_check.py",
    "tests/test_workflow_steps_batch_record_check.py",
    "tests/test_workflow_steps_bill_of_materials_change_review.py",
    "tests/test_workflow_steps_component_shortage_outlook.py",
    "tests/test_workflow_steps_downtime_cause_review.py",
    "tests/test_workflow_steps_first_article_inspection_check.py",
    "tests/test_workflow_steps_gauge_calibration_failure_impact.py",
    "tests/test_workflow_steps_inspection_readiness_check.py",
    "tests/test_workflow_steps_late_production_order_list.py",
    "tests/test_workflow_steps_lot_trace_and_recall_scope.py",
    "tests/test_workflow_steps_maintenance_job_debrief_draft.py",
    "tests/test_workflow_steps_maintenance_request_review.py",
    "tests/test_workflow_steps_maintenance_work_order_enrichment.py",
    "tests/test_workflow_steps_material_compliance_declaration_gap_list.py",
    "tests/test_workflow_steps_material_planning_exception_review.py",
    "tests/test_workflow_steps_preventive_maintenance_compliance_report.py",
    "tests/test_workflow_steps_production_order_completion_variance.py",
    "tests/test_workflow_steps_production_order_readiness_check.py",
    "tests/test_workflow_steps_production_part_approval_check.py",
    "tests/test_workflow_steps_production_shift_handover.py",
    "tests/test_workflow_steps_quality_non_conformance_review.py",
    "tests/test_workflow_steps_repeat_failure_asset_review.py",
    "tests/test_workflow_steps_repeat_non_conformance_pattern_list.py",
    "tests/test_workflow_steps_safety_incident_report_review.py",
    "tests/test_workflow_steps_scrap_and_rework_analysis.py",
    "tests/test_workflow_steps_supplier_corrective_action_follow_up.py",
    "tests/test_workflow_steps_supplier_non_conformance_notice_draft.py",
    "tests/test_workflow_steps_warranty_claim_assessment.py",
    "tests/test_workflow_steps_warranty_failure_trend_report.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_does_not_say_phrase_is_not_in_the_tests_own_input",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_a_tool_a_test_names_is_one_the_agent_holds_or_a_held_change",
        "test_a_workflow_agent_has_a_workflow_file_and_no_other_agent_has_one",
        "test_a_workflow_file_wraps_its_agent_with_a_form_one_work_step_and_a_result",
        "test_a_workflow_of_fixed_steps_names_its_agent_its_folder_and_its_message",
        "test_an_agent_file_says_what_the_pack_fixes",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_every_folder_has_its_files",
        "test_no_agent_built_so_far_holds_a_change_that_waits",
        "test_the_index_links_every_folder_and_nothing_that_is_not_there",
        "test_the_instructions_do_not_use_a_tests_own_case_as_an_example",
        "test_the_instructions_name_no_tool_show_no_field_name_and_hold_no_secrecy_wording",
        "test_the_message_a_workflow_builds_is_a_message_the_tests_send"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
